import * as tf from "@tensorflow/tfjs";

/**
 * Keras 3.13 → TF.js Converter 4.22 호환 패치 후 모델 로드.
 *
 * 단순 tf.loadLayersModel(url)이 실패하는 이유:
 *  1) Keras 3.x는 InputLayer config에 `batch_shape`를 쓰는데 TF.js loader는 `batch_input_shape`를 기대.
 *  2) weightsManifest의 weight name에 `sequential_N/` prefix가 붙어있는데 layer name과 안 맞음.
 *
 * 두 가지 모두 메모리상에서 패치하고 tf.io.fromMemory로 로드한다.
 */
export async function loadDrawingModel(baseUrl: string): Promise<tf.LayersModel> {
  const jsonUrl = `${baseUrl}/model.json`;
  const json = (await (await fetch(jsonUrl)).json()) as any;

  // 패치 1: InputLayer.batch_shape → batch_input_shape
  const layers = json.modelTopology?.model_config?.config?.layers ?? [];
  for (const layer of layers) {
    if (layer.class_name === "InputLayer" && layer.config?.batch_shape) {
      layer.config.batch_input_shape = layer.config.batch_shape;
      delete layer.config.batch_shape;
    }
  }

  // 패치 2: weightSpecs 이름의 sequential_N/ prefix 제거
  for (const group of json.weightsManifest ?? []) {
    for (const w of group.weights ?? []) {
      w.name = w.name.replace(/^sequential(_\d+)?\//, "");
    }
  }

  // weight bin 파일들을 fetch하고 하나의 ArrayBuffer로 연결
  const buffers: ArrayBuffer[] = [];
  for (const group of json.weightsManifest) {
    for (const path of group.paths) {
      const buf = await (await fetch(`${baseUrl}/${path}`)).arrayBuffer();
      buffers.push(buf);
    }
  }
  const total = buffers.reduce((s, b) => s + b.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const b of buffers) {
    merged.set(new Uint8Array(b), offset);
    offset += b.byteLength;
  }

  const weightSpecs = json.weightsManifest.flatMap((g: any) => g.weights);
  return tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: json.modelTopology,
      weightSpecs,
      weightData: merged.buffer,
    }),
  );
}
