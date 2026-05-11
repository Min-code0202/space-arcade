import * as tf from "@tensorflow/tfjs";

/**
 * 캔버스 → 모델 입력 텐서 + 디버그용 28×28 미리보기 픽셀.
 *
 * 단계:
 *   1) 검정 픽셀의 bounding box 추출 (흰 배경에서 stroke만 있는 영역)
 *   2) 정사각형으로 padding 1.2배 (가운데 정렬)
 *   3) 28×28 bilinear resize
 *   4) grayscale (mean of RGB)
 *   5) 색 반전 + 0~1 정규화 → 검정 배경 / 흰 stroke / 값 0~1
 *
 * 반환:
 *   - tensor: 모델 입력용 [1, 28, 28, 1]. 호출 측에서 dispose 책임.
 *   - preview: 28×28×1 = 784 길이 Float32Array (0~1). 디버그/결과화면 미리보기용.
 *   - 빈 캔버스면 null.
 */
export interface PreprocessResult {
  tensor: tf.Tensor4D;
  preview: Float32Array;
}

const PAD_FACTOR = 1.2;

export function preprocessCanvas(source: HTMLCanvasElement): PreprocessResult | null {
  const w = source.width;
  const h = source.height;
  const sctx = source.getContext("2d");
  if (!sctx) return null;

  const data = sctx.getImageData(0, 0, w, h).data;

  // bounding box — 흰색(R=G=B=255)이 아닌 픽셀 영역 찾기
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      // stroke가 검정/회색이면 RGB 합이 작음. 임계 700 정도면 안전 (255+255+200=710 같은 약간의 회색도 stroke로 인식).
      if (data[i] + data[i + 1] + data[i + 2] < 700) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const side = Math.ceil(Math.max(bw, bh) * PAD_FACTOR);

  // 정사각형 캔버스에 가운데 정렬해서 옮겨 그리기 — 학습 데이터와 동일한 padding 비율.
  const tmp = document.createElement("canvas");
  tmp.width = side;
  tmp.height = side;
  const tctx = tmp.getContext("2d")!;
  tctx.fillStyle = "#ffffff";
  tctx.fillRect(0, 0, side, side);
  const offsetX = (side - bw) / 2;
  const offsetY = (side - bh) / 2;
  tctx.drawImage(source, minX, minY, bw, bh, offsetX, offsetY, bw, bh);

  // 28×28 텐서 + 반전/정규화
  const tensor = tf.tidy(() => {
    let t = tf.browser
      .fromPixels(tmp)
      .resizeBilinear([28, 28])
      .mean(2)
      .expandDims(2)
      .expandDims(0)
      .toFloat();
    // 흰배경(255)/검정stroke(0) → 검정배경(0)/흰stroke(1)
    return tf.scalar(1.0).sub(t.div(tf.scalar(255.0))) as tf.Tensor4D;
  });

  const preview = tensor.dataSync() as Float32Array;
  // dataSync()가 backed buffer 공유라 안전하게 copy
  const previewCopy = new Float32Array(preview);
  return { tensor, preview: previewCopy };
}
