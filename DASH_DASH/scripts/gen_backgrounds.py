"""
Dark Fantasy Background Generator — Dark Souls / Dragon Quest 스타일
각 페이즈별 전통 판타지 배경 생성 (석재 던전, 성, 동굴, 지옥 용암)
"""

import random
import math
import os
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
W, H = 1920, 540   # far/near 레이어 폭 (캔버스 2배)

rng = random.Random(42)


# ── 색상 헬퍼 ──────────────────────────────────────────────────────────────

def lerp_color(c1, c2, t):
    return tuple(int(a + (b - a) * t) for a, b in zip(c1, c2))

def noise(x, y, scale=0.01, octaves=4):
    val = 0
    amp = 1.0
    freq = scale
    for _ in range(octaves):
        px = x * freq
        py = y * freq
        gx = int(px) & 255
        gy = int(py) & 255
        frac_x = px - int(px)
        frac_y = py - int(py)
        h00 = (gx * 1619 + gy * 31337 + 1013) % 256
        h10 = ((gx+1) * 1619 + gy * 31337 + 1013) % 256
        h01 = (gx * 1619 + (gy+1) * 31337 + 1013) % 256
        h11 = ((gx+1) * 1619 + (gy+1) * 31337 + 1013) % 256
        u = frac_x * frac_x * (3 - 2 * frac_x)
        v = frac_y * frac_y * (3 - 2 * frac_y)
        val += amp * (h00 + u*(h10-h00) + v*(h01-h00) + u*v*(h11-h01-h10+h00)) / 255
        amp *= 0.5
        freq *= 2
    return val / (2 - 2**(-octaves+1))


# ── 공통 도구 ─────────────────────────────────────────────────────────────

def draw_stone_texture(draw, x0, y0, x1, y1, base_color, seed=0):
    """벽돌/석재 텍스처 패치"""
    rr = random.Random(seed)
    bw = rr.randint(48, 80)
    bh = rr.randint(28, 40)
    row = 0
    y = y0
    while y < y1:
        offset = (row % 2) * (bw // 2)
        x = x0 - offset
        while x < x1:
            b_x0 = max(x0, x)
            b_y0 = max(y0, y)
            b_x1 = min(x1, x + bw - 2)
            b_y1 = min(y1, y + bh - 2)
            if b_x1 > b_x0 and b_y1 > b_y0:
                var = rr.randint(-18, 18)
                c = tuple(max(0, min(255, v + var)) for v in base_color)
                draw.rectangle([b_x0, b_y0, b_x1, b_y1], fill=c)
                # 상단 하이라이트
                c_hi = tuple(min(255, v + 25) for v in c)
                draw.rectangle([b_x0, b_y0, b_x1, b_y0 + 2], fill=c_hi)
                # 우측 그림자
                c_sh = tuple(max(0, v - 30) for v in c)
                draw.rectangle([b_x1 - 2, b_y0, b_x1, b_y1], fill=c_sh)
            x += bw
        y += bh
        row += 1

def draw_column(draw, cx, y0, y1, w, color):
    """석재 기둥"""
    hw = w // 2
    # 기둥 몸통
    for dy in range(y1 - y0):
        shade = 1.0 - 0.4 * abs(dy / (y1-y0) - 0.5) * 2
        c = tuple(int(v * shade) for v in color)
        draw.rectangle([cx-hw, y0+dy, cx+hw, y0+dy], fill=c)
    # 기둥 캡
    draw.rectangle([cx-hw-4, y0, cx+hw+4, y0+12], fill=tuple(min(255,v+30) for v in color))
    draw.rectangle([cx-hw-4, y1-12, cx+hw+4, y1], fill=tuple(min(255,v+20) for v in color))

def draw_torch(img, draw, cx, cy, seed=0):
    """횃불 — 불꽃 이펙트"""
    rr = random.Random(seed)
    # 횃불 홀더
    draw.rectangle([cx-4, cy, cx+4, cy+24], fill=(80, 50, 20))
    draw.rectangle([cx-6, cy-4, cx+6, cy+4], fill=(100, 70, 30))
    # 불꽃 글로우 (레이어드)
    for r in range(28, 0, -2):
        alpha = int(80 * (1 - r/28))
        glow = Image.new('RGBA', (r*2, r*2), (0,0,0,0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([0, 0, r*2-1, r*2-1], fill=(220, 120, 20, alpha))
        img.paste(glow, (cx-r, cy-r-16), glow)
    # 불꽃 코어
    for i in range(8):
        ox = rr.randint(-5, 5)
        oy = rr.randint(-20, -5)
        r = rr.randint(3, 7)
        c = rr.choice([(255,200,50,200),(255,140,20,180),(255,80,10,150)])
        flame = Image.new('RGBA', (r*2, r*2), (0,0,0,0))
        fd = ImageDraw.Draw(flame)
        fd.ellipse([0,0,r*2-1,r*2-1], fill=c)
        img.paste(flame, (cx+ox-r, cy+oy-r), flame)

def draw_arch(draw, cx, y_top, w, h, color):
    """고딕 아치"""
    # 아치 기둥
    pw = max(8, w//8)
    draw.rectangle([cx-w//2, y_top+h//3, cx-w//2+pw, y_top+h], fill=color)
    draw.rectangle([cx+w//2-pw, y_top+h//3, cx+w//2, y_top+h], fill=color)
    # 아치 상단 (아치형)
    for angle in range(0, 181, 2):
        rad = math.radians(angle)
        x1 = cx + int((w//2-pw//2) * math.cos(rad))
        y1 = y_top + h//3 + int((h//3) * (1 - math.sin(rad)))
        draw.ellipse([x1-pw//2, y1-pw//2, x1+pw//2, y1+pw//2], fill=color)

def draw_skull(draw, cx, cy, size, color):
    """해골 아이콘"""
    s = size
    # 두개골
    draw.ellipse([cx-s, cy-s, cx+s, cy+s//2], fill=color)
    # 턱
    draw.rectangle([cx-s*3//4, cy+s//4, cx+s*3//4, cy+s*3//4], fill=color)
    # 눈
    ec = tuple(max(0,v-60) for v in color)
    draw.ellipse([cx-s//2-s//4, cy-s//4, cx-s//4, cy+s//4], fill=ec)
    draw.ellipse([cx+s//4, cy-s//4, cx+s//2+s//4, cy+s//4], fill=ec)
    # 코
    draw.polygon([
        (cx, cy+s//4), (cx-s//5, cy+s*3//5), (cx+s//5, cy+s*3//5)
    ], fill=ec)


# ══════════════════════════════════════════════════════════════════════════════
# NORMAL — Arcane (어두운 석재 던전, 고딕 아치, 횃불)
# ══════════════════════════════════════════════════════════════════════════════

def gen_normal_far(variant):
    """Far: 먼 배경 — 석재 벽 + 고딕 창문 실루엣"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 100 + 1)

    # 배경 그라디언트 (어두운 석재 갈색)
    for y in range(H):
        t = y / H
        c = lerp_color((18, 12, 6), (8, 5, 2), t)
        draw.line([(0, y), (W, y)], fill=c)

    # 먼 성 실루엣
    castle_colors = [(28, 18, 8), (22, 14, 5), (32, 22, 10)]
    castle_y = rr.randint(180, 260)
    cx_list = [rr.randint(100, W-100) for _ in range(rr.randint(3, 5))]
    for cx in cx_list:
        tw = rr.randint(40, 80)
        th = rr.randint(80, 160)
        c = rr.choice(castle_colors)
        # 탑 본체
        draw.rectangle([cx-tw//2, castle_y-th, cx+tw//2, H], fill=c)
        # 성벽 톱니
        for bx in range(cx-tw//2, cx+tw//2, 16):
            if rr.random() > 0.4:
                draw.rectangle([bx, castle_y-th-14, bx+10, castle_y-th], fill=c)
        # 고딕 창문 실루엣 (뾰족한 아치)
        for wy_off in range(20, th-20, 40):
            wcy = castle_y - th + wy_off
            draw.rectangle([cx-tw//4, wcy, cx+tw//4, wcy+16], fill=(5,3,1))
            draw.polygon([
                (cx-tw//4, wcy), (cx, wcy-10), (cx+tw//4, wcy)
            ], fill=(5,3,1))

    # 석재 벽 (배경 중간 레이어)
    wall_y = H - 180
    draw_stone_texture(draw, 0, wall_y, W, H, (38, 26, 14), seed=variant*77)

    # 기둥 실루엣
    for i in range(rr.randint(3, 5)):
        pcx = rr.randint(80, W-80)
        draw_column(draw, pcx, wall_y - 100, H, rr.randint(28, 44), (48, 32, 16))

    return img.convert('RGB')


def gen_normal_near(variant):
    """Near: 가까운 전경 — 아치, 횃불, 석재 기둥"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 100 + 2)

    # 바닥 석재 플랫폼
    arch_y = H - 200
    for ax in range(0, W, rr.randint(280, 360)):
        aw = rr.randint(160, 240)
        c = (52, 36, 18)
        draw.rectangle([ax, arch_y, ax+aw, arch_y+12], fill=c)
        # 아치 기둥
        draw_column(draw, ax+24, arch_y-80, arch_y, 24, (44, 30, 14))
        draw_column(draw, ax+aw-24, arch_y-80, arch_y, 24, (44, 30, 14))
        # 아치형 상단 (반원)
        for ang in range(0, 181, 3):
            rad = math.radians(ang)
            r = aw // 2
            cx2 = ax + aw//2 + int(r * math.cos(rad))
            cy2 = arch_y - 40 - int(r//2 * math.sin(rad))
            draw.ellipse([cx2-8, cy2-8, cx2+8, cy2+8], fill=(44, 30, 14))

    # 횃불
    for i in range(rr.randint(3, 5)):
        tx = rr.randint(100, W-100)
        ty = H - rr.randint(220, 300)
        draw_torch(img, draw, tx, ty, seed=i+variant*10)
        draw.rectangle([tx-6, ty, tx+6, ty+30], fill=(60, 40, 16))

    # 마법진 (아케인 심볼)
    for i in range(rr.randint(2, 4)):
        mx = rr.randint(100, W-100)
        my = H - rr.randint(40, 100)
        r = rr.randint(20, 40)
        glow_c = (100, 60, 200, 60)
        glow = Image.new('RGBA', (r*4, r*4), (0,0,0,0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([r, r, r*3, r*3], outline=(120, 80, 220, 80), width=2)
        for j in range(6):
            ang = j * 60
            ex = r*2 + int(r*0.8*math.cos(math.radians(ang)))
            ey = r*2 + int(r*0.8*math.sin(math.radians(ang)))
            gd.line([r*2, r*2, ex, ey], fill=(100, 60, 200, 60), width=1)
        img.paste(glow, (mx-r*2, my-r*2), glow)

    return img


# ══════════════════════════════════════════════════════════════════════════════
# FLIGHT — Astral (밤하늘, 산악 성채 실루엣, 달빛)
# ══════════════════════════════════════════════════════════════════════════════

def gen_flight_far(variant):
    """Far: 밤하늘 + 달 + 원경 산악/성"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 200 + 1)

    # 밤하늘 그라디언트
    for y in range(H):
        t = y / H
        c = lerp_color((6, 8, 22), (14, 18, 38), t)
        draw.line([(0, y), (W, y)], fill=c)

    # 별 (크기 다양)
    for _ in range(rr.randint(200, 350)):
        sx = rr.randint(0, W)
        sy = rr.randint(0, H*2//3)
        sr = rr.choice([1, 1, 1, 2, 3])
        bright = rr.randint(160, 255)
        c_star = (bright, bright, rr.randint(200, 255))
        draw.ellipse([sx-sr, sy-sr, sx+sr, sy+sr], fill=c_star)

    # 달
    moon_x = rr.randint(W//4, 3*W//4)
    moon_y = rr.randint(40, 120)
    moon_r = rr.randint(50, 80)
    draw.ellipse([moon_x-moon_r, moon_y-moon_r, moon_x+moon_r, moon_y+moon_r],
                 fill=(220, 215, 190))
    # 달 그림자 (크레이터 분위기)
    draw.ellipse([moon_x-moon_r+10, moon_y-moon_r+8,
                  moon_x+moon_r+10, moon_y+moon_r+8],
                 fill=(14, 18, 38))  # 달 일부 가리기 (반달)
    # 달빛 글로우
    for gr in range(moon_r+80, moon_r, -10):
        alpha = int(20 * (1 - (gr-moon_r)/80))
        glow = Image.new('RGBA', (gr*2, gr*2), (0,0,0,0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([0,0,gr*2-1,gr*2-1], fill=(200, 200, 150, alpha))
        img.paste(glow, (moon_x-gr, moon_y-gr), glow)

    # 원경 산악 실루엣
    mountain_col = [(18, 22, 40), (22, 26, 48), (14, 18, 34)]
    for layer in range(3):
        rr2 = random.Random(variant*200 + layer*7)
        pts = [(0, H)]
        x = 0
        peak_h = H - rr2.randint(120+layer*40, 200+layer*40)
        while x < W:
            peak_h = max(80, min(H-100, peak_h + rr2.randint(-60, 60)))
            pts.append((x, peak_h))
            x += rr2.randint(60, 140)
        pts.append((W, H))
        draw.polygon(pts, fill=mountain_col[layer])

    # 원경 성 탑
    c_castle = (20, 24, 44)
    for i in range(rr.randint(2, 4)):
        tcx = rr.randint(W//4, 3*W//4)
        th = rr.randint(120, 200)
        tw = rr.randint(30, 60)
        ty = H - th - rr.randint(60, 120)
        draw.rectangle([tcx-tw//2, ty, tcx+tw//2, H], fill=c_castle)
        # 뾰족한 탑 지붕
        draw.polygon([
            (tcx-tw//2, ty), (tcx, ty-40), (tcx+tw//2, ty)
        ], fill=(16, 20, 38))
        # 창문 실루엣
        for wy in range(ty+20, ty+th, 50):
            draw.rectangle([tcx-8, wy, tcx+8, wy+20], fill=(6, 8, 18))
            draw.polygon([(tcx-8, wy), (tcx, wy-8), (tcx+8, wy)], fill=(6, 8, 18))

    return img.convert('RGB')


def gen_flight_near(variant):
    """Near: 전경 구름 + 가까운 성벽"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 200 + 2)

    # 구름 (반투명)
    for i in range(rr.randint(4, 8)):
        cx = rr.randint(0, W)
        cy = rr.randint(60, 200)
        cw = rr.randint(120, 280)
        ch = rr.randint(30, 60)
        alpha = rr.randint(30, 70)
        cloud = Image.new('RGBA', (cw, ch), (0,0,0,0))
        cd = ImageDraw.Draw(cloud)
        for j in range(5):
            br = rr.randint(ch//2, ch)
            bx = rr.randint(0, cw-br*2)
            cd.ellipse([bx, ch-br*2, bx+br*2, ch], fill=(60, 70, 90, alpha))
        img.paste(cloud, (cx-cw//2, cy-ch//2), cloud)

    # 근경 성탑 (더 크고 디테일)
    for i in range(rr.randint(2, 3)):
        tcx = rr.randint(100, W-100)
        tw = rr.randint(50, 80)
        th = rr.randint(160, 260)
        ty = H - th
        c = (24, 30, 54)
        draw.rectangle([tcx-tw//2, ty, tcx+tw//2, H], fill=c)
        # 성벽 톱니
        for bx in range(tcx-tw//2, tcx+tw//2, 18):
            draw.rectangle([bx+2, ty-16, bx+14, ty], fill=c)
        # 창문 (빛 있음)
        for wy in range(ty+30, ty+th, 60):
            wc = (60, 80, 30, 160)  # 황록색 창문 빛
            wimg = Image.new('RGBA', (20, 28), (0,0,0,0))
            wd = ImageDraw.Draw(wimg)
            wd.rectangle([0, 0, 19, 27], fill=wc)
            img.paste(wimg, (tcx-10, wy), wimg)
        # 뾰족 지붕
        draw.polygon([
            (tcx-tw//2, ty), (tcx, ty-50), (tcx+tw//2, ty)
        ], fill=(18, 22, 44))

    return img


# ══════════════════════════════════════════════════════════════════════════════
# FLIP — Reversal (지하 동굴, 종유석, 보라빛 수정)
# ══════════════════════════════════════════════════════════════════════════════

def gen_flip_far(variant):
    """Far: 지하 동굴 원경"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 300 + 1)

    # 어두운 동굴 배경
    for y in range(H):
        t = y / H
        c = lerp_color((12, 6, 24), (6, 3, 14), t)
        draw.line([(0, y), (W, y)], fill=c)

    # 원경 동굴 벽 (불규칙한 암벽)
    for layer in range(2):
        rr2 = random.Random(variant*300 + layer*13)
        # 천장 종유석 실루엣
        pts_top = [(0, 0)]
        x = 0
        while x < W:
            dy = rr2.randint(20, 80+layer*40)
            pts_top.append((x, dy))
            x += rr2.randint(30, 70)
        pts_top.append((W, 0))
        c_rock = (18+layer*8, 10+layer*4, 30+layer*10)
        draw.polygon(pts_top, fill=c_rock)

        # 바닥 석순 실루엣
        pts_bot = [(0, H)]
        x = 0
        while x < W:
            dy = H - rr2.randint(20, 60+layer*30)
            pts_bot.append((x, dy))
            x += rr2.randint(30, 70)
        pts_bot.append((W, H))
        draw.polygon(pts_bot, fill=c_rock)

    # 보라빛 수정 광원 (원경)
    for i in range(rr.randint(8, 15)):
        cx = rr.randint(0, W)
        cy = rr.randint(H//4, 3*H//4)
        cr = rr.randint(30, 80)
        alpha = rr.randint(20, 50)
        glow = Image.new('RGBA', (cr*2, cr*2), (0,0,0,0))
        gd = ImageDraw.Draw(glow)
        gd.ellipse([0,0,cr*2-1,cr*2-1], fill=(140, 60, 220, alpha))
        img.paste(glow, (cx-cr, cy-cr), glow)

    return img.convert('RGB')


def gen_flip_near(variant):
    """Near: 전경 종유석/석순 + 수정"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 300 + 2)

    # 천장 종유석
    for i in range(rr.randint(12, 20)):
        sx = rr.randint(0, W)
        sh = rr.randint(40, 100)
        sw = rr.randint(8, 20)
        c = rr.choice([(60, 30, 80), (50, 25, 70), (70, 35, 90)])
        draw.polygon([
            (sx-sw//2, 0), (sx+sw//2, 0), (sx, sh)
        ], fill=c)
        # 수정 빛
        if rr.random() > 0.5:
            alpha = rr.randint(60, 120)
            cx2 = sx
            cr2 = rr.randint(10, 25)
            glow = Image.new('RGBA', (cr2*2, cr2*2), (0,0,0,0))
            gd = ImageDraw.Draw(glow)
            gd.ellipse([0,0,cr2*2-1,cr2*2-1], fill=(160, 80, 255, alpha))
            img.paste(glow, (cx2-cr2, sh-cr2//2), glow)

    # 바닥 석순
    for i in range(rr.randint(10, 18)):
        sx = rr.randint(0, W)
        sh = rr.randint(30, 80)
        sw = rr.randint(8, 18)
        c = rr.choice([(55, 28, 75), (45, 22, 65)])
        draw.polygon([
            (sx-sw//2, H), (sx+sw//2, H), (sx, H-sh)
        ], fill=c)

    # 보라 수정 클러스터 (전경)
    for i in range(rr.randint(3, 6)):
        cx = rr.randint(50, W-50)
        cy = rr.randint(H//3, 2*H//3)
        for j in range(rr.randint(3, 6)):
            angle = rr.uniform(0, math.pi*2)
            length = rr.randint(15, 40)
            width = rr.randint(4, 10)
            ex = cx + int(length * math.cos(angle))
            ey = cy + int(length * math.sin(angle))
            c = rr.choice([(180, 100, 255, 200), (140, 70, 220, 180), (200, 120, 255, 220)])
            crystal = Image.new('RGBA', (abs(ex-cx)+width*2, abs(ey-cy)+width*2), (0,0,0,0))
            cd = ImageDraw.Draw(crystal)
            cd.polygon([
                (width, abs(ey-cy)),
                (abs(ex-cx), width),
                (abs(ex-cx)+width, abs(ey-cy)+width),
                (width, abs(ey-cy)+width*2),
            ], fill=c)
            img.paste(crystal, (min(cx,ex)-width, min(cy,ey)-width), crystal)

    # 용암 웅덩이 (바닥, 보라/파랑)
    for i in range(rr.randint(2, 4)):
        px = rr.randint(100, W-100)
        pw = rr.randint(60, 140)
        pool = Image.new('RGBA', (pw, 12), (0,0,0,0))
        pd = ImageDraw.Draw(pool)
        for x in range(pw):
            t = x/pw
            c = lerp_color((100, 40, 180), (60, 20, 140), t)
            pd.line([(x, 0), (x, 11)], fill=(*c, 180))
        img.paste(pool, (px-pw//2, H-12), pool)

    return img


# ══════════════════════════════════════════════════════════════════════════════
# EXTREME — Inferno (용암 던전, 해골, 불기둥, 붕괴한 석재)
# ══════════════════════════════════════════════════════════════════════════════

def gen_extreme_far(variant):
    """Far: 용암 동굴 원경"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 400 + 1)

    # 지옥불 배경 그라디언트
    for y in range(H):
        t = y / H
        c = lerp_color((30, 8, 2), (60, 20, 4), t)
        # 용암 글로우 (하단)
        if y > H * 0.7:
            t2 = (y - H*0.7) / (H*0.3)
            c = lerp_color(c, (120, 40, 8), t2*0.6)
        draw.line([(0, y), (W, y)], fill=c)

    # 검은 암벽 실루엣 (층별)
    for layer in range(3):
        rr2 = random.Random(variant*400 + layer*17)
        pts = [(0, H)]
        x = 0
        base_h = H - 80 - layer * 60
        while x < W:
            y_peak = base_h + rr2.randint(-40, 30)
            pts.append((x, y_peak))
            x += rr2.randint(40, 100)
        pts.append((W, H))
        c = (8+layer*4, 3+layer*2, 1+layer)
        draw.polygon(pts, fill=c)

    # 용암 강 (원경)
    lava_y = H - rr.randint(50, 90)
    for y in range(lava_y, H):
        t = (y - lava_y) / (H - lava_y)
        c = lerp_color((220, 80, 10), (180, 40, 5), t)
        # 용암 노이즈
        n = noise(y * 0.1, variant * 0.5, scale=0.05)
        br = int(n * 60)
        c = tuple(min(255, v + br) for v in c)
        draw.line([(0, y), (W, y)], fill=c)

    # 불기둥 (원경, 실루엣)
    for i in range(rr.randint(4, 7)):
        fx = rr.randint(0, W)
        fh = rr.randint(60, 140)
        fw = rr.randint(16, 32)
        for fy in range(fh):
            t = fy / fh
            alpha = int(120 * (1 - t))
            fc = (220+rr.randint(-20,20), 100+rr.randint(-30,30), 10, alpha)
            glow = Image.new('RGBA', (fw, 2), (0,0,0,0))
            gd = ImageDraw.Draw(glow)
            gd.rectangle([0,0,fw-1,1], fill=fc)
            img.paste(glow, (fx-fw//2, lava_y-fy), glow)

    return img.convert('RGB')


def gen_extreme_near(variant):
    """Near: 전경 해골/뼈, 용암 균열, 부서진 기둥"""
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    rr = random.Random(variant * 400 + 2)

    # 용암 균열 (바닥)
    for i in range(rr.randint(5, 10)):
        cx = rr.randint(0, W)
        length = rr.randint(80, 200)
        pts = [(cx, H-20)]
        x = cx
        y = H - 20
        for _ in range(rr.randint(5, 10)):
            x += rr.randint(-20, 20)
            y -= rr.randint(5, 20)
            pts.append((x, y))
        # 균열 글로우
        for j in range(3):
            gw = 3 - j
            alpha = [120, 80, 40][j]
            gc = (220, 80, 10, alpha)
            if len(pts) >= 2:
                crack = Image.new('RGBA', (W, H), (0,0,0,0))
                cd = ImageDraw.Draw(crack)
                cd.line(pts, fill=gc, width=gw)
                img = Image.alpha_composite(img, crack)
                draw = ImageDraw.Draw(img)

    # 부서진 기둥
    for i in range(rr.randint(3, 5)):
        pcx = rr.randint(100, W-100)
        ph = rr.randint(100, 200)
        pw = rr.randint(20, 36)
        # 기둥 몸통 (균열 있는 붉은 석재)
        draw_stone_texture(draw, pcx-pw//2, H-ph, pcx+pw//2, H,
                          (60, 22, 8), seed=i+variant*11)
        # 부서진 상단 (불규칙)
        for bx in range(pcx-pw//2, pcx+pw//2, 6):
            bh = rr.randint(8, 24)
            draw.rectangle([bx, H-ph-bh, bx+5, H-ph], fill=(52, 18, 6))

    # 해골 (바닥에 쌓인 해골들)
    for i in range(rr.randint(4, 8)):
        sx = rr.randint(50, W-50)
        sy = H - rr.randint(40, 80)
        size = rr.randint(8, 16)
        c = (100, 85, 60)
        draw_skull(draw, sx, sy, size, c)

    # 불꽃 (전경)
    for i in range(rr.randint(4, 7)):
        fx = rr.randint(50, W-50)
        fy = H - rr.randint(20, 60)
        draw_torch(img, draw, fx, fy, seed=i+variant*20)

    # 용암 웅덩이 (전경, 밝음)
    for i in range(rr.randint(3, 5)):
        lx = rr.randint(50, W-50)
        lw = rr.randint(60, 160)
        lava = Image.new('RGBA', (lw, 16), (0,0,0,0))
        ld = ImageDraw.Draw(lava)
        for x in range(lw):
            t = x/lw
            n_val = noise(x*0.1, i*10+variant, scale=0.08)
            c = lerp_color((255, 120, 20), (200, 60, 5), t)
            c = tuple(min(255, v + int(n_val*40)) for v in c)
            ld.line([(x, 0), (x, 15)], fill=(*c, 200))
        img.paste(lava, (lx-lw//2, H-16), lava)

    return img


# ══════════════════════════════════════════════════════════════════════════════
# 메인 실행
# ══════════════════════════════════════════════════════════════════════════════

GENERATORS = {
    'normal': (gen_normal_far, gen_normal_near),
    'flight': (gen_flight_far, gen_flight_near),
    'flip':   (gen_flip_far,   gen_flip_near),
    'extreme':(gen_extreme_far, gen_extreme_near),
}

def main():
    os.makedirs(OUT, exist_ok=True)
    for phase, (gen_far, gen_near) in GENERATORS.items():
        for variant in range(3):
            print(f'Generating {phase} variant {variant}...')
            far_img  = gen_far(variant)
            near_img = gen_near(variant)

            far_path  = os.path.join(OUT, f'bg_{phase}_{variant}_far.jpg')
            near_path = os.path.join(OUT, f'bg_{phase}_{variant}_near.png')

            far_img.save(far_path, 'JPEG', quality=92)
            near_img.save(near_path, 'PNG')
            print(f'  -> {far_path}')
            print(f'  -> {near_path}')
    print('Done.')

if __name__ == '__main__':
    main()
