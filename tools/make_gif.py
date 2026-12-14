# 创意工坊预览 GIF：按功能逐个放大展示 + 中英字幕，擦除转场，无缝循环，256×256 < 1 MB
# 素材：shots/gif/{dark,light,en,edit,onboard}.png（1920×1080，演示数据，见 README 的截图命令）
# 用法: python tools/make_gif.py [colors=200]
import os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'shots', 'gif')
OUT = os.path.join(ROOT, 'we', 'preview.gif')
COLORS = int(sys.argv[1]) if len(sys.argv) > 1 else 200
S = 256
F_ZH = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 14)
F_EN = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 10)
F_TITLE = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 22)

img = {n: Image.open(os.path.join(SRC, n + '.png')).convert('RGB') for n in ['dark', 'light', 'en', 'edit', 'onboard']}

# (素材, 方形裁切 x, y, 边长, 中文, English)
SCENES = [
    ('overview', 0, 0, 0, '工位 DeskHUD · 办公桌面', 'Office desktop HUD for Wallpaper Engine'),
    ('dark', 140, 20, 480, '工时进度 · 农历节气 · 下班倒计时', 'Workday progress & clock-out countdown'),
    ('dark', 630, 56, 660, 'Office 文档纸页预览', 'Word · Excel · PowerPoint · PDF previews'),
    ('dark', 630, 590, 420, 'AI Agent 进度看板', 'Claude Code · Codex · Antigravity progress'),
    ('dark', 1462, 250, 430, '收件箱一览（IMAP 只读）', 'Inbox at a glance (read-only IMAP)'),
    ('dark', 150, 330, 460, '今日日程 · 会议倒计时', "Today's meetings with countdown"),
    ('dark', 150, 640, 450, '待办清单 · 壁纸上直接勾选', 'To-dos you can tick right on the wallpaper'),
    ('dark', 1460, 620, 430, '系统状态 · 最近下载与截图', 'System stats, downloads & screenshots'),
    ('edit', 560, 0, 700, '拖动分隔线，自由调整每个框', 'Drag dividers to resize every panel'),
    ('light', 140, 20, 700, '深浅主题 · 白天自动浅色', 'Light & dark themes, auto by time of day'),
    ('en', 1240, 0, 680, '中文 / English 一键切换', 'Bilingual UI — switch anytime'),
    ('onboard', 880, 150, 780, '一键安装本机服务 · 数据不出电脑', 'One-click local setup — data stays on your PC'),
]

def caption(im, zh, en):
    d = ImageDraw.Draw(im, 'RGBA')
    d.rectangle([0, S - 44, S, S], fill=(10, 14, 24, 215))
    d.rectangle([0, S - 44, S, S - 43], fill=(122, 162, 255, 255))
    for txt, f, y, col in [(zh, F_ZH, S - 40, (255, 255, 255)), (en, F_EN, S - 19, (175, 190, 220))]:
        w = d.textlength(txt, font=f)
        d.text(((S - w) / 2, y), txt, font=f, fill=col)
    return im

def scene(src, x, y, side, zh, en):
    if src == 'overview':
        full = img['dark']
        bg = full.resize((S * 1080 // 1080 * 1920 // 1080, S)).crop((0, 0, S, S)).filter(ImageFilter.GaussianBlur(6))
        bg = Image.blend(bg, Image.new('RGB', (S, S), (8, 10, 16)), 0.45)
        small = full.resize((S - 16, (S - 16) * 1080 // 1920), Image.LANCZOS)
        bg.paste(small, (8, 52))
        d = ImageDraw.Draw(bg)
        t = 'DeskHUD'; w = d.textlength(t, font=F_TITLE)
        d.text(((S - w) / 2, 12), t, font=F_TITLE, fill=(255, 255, 255))
        return caption(bg, zh, en)
    return caption(img[src].crop((x, y, x + side, y + side)).resize((S, S), Image.LANCZOS), zh, en)

frames = [scene(*s) for s in SCENES]

# 共享调色板：每个场景取样，饱和色（强调色、纸页色）加权多放几份
sample = Image.new('RGB', (S, S * len(frames)))
for i, f in enumerate(frames): sample.paste(f, (0, S * i))
pal = sample.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT)
Q = lambda im: im.quantize(palette=pal, dither=Image.Dither.NONE)

seq, dur = [], []
HOLD, STEPS, STEP_MS = 1800, 5, 50
for i, f in enumerate(frames):
    nxt = frames[(i + 1) % len(frames)]
    seq.append(Q(f)); dur.append(HOLD)
    for k in range(1, STEPS):                      # 从左到右擦除到下一场景
        cut = S * k // STEPS
        m = f.copy(); m.paste(nxt.crop((0, 0, cut, S)), (0, 0))
        d = ImageDraw.Draw(m); d.line([(cut, 0), (cut, S)], fill=(122, 162, 255), width=2)
        seq.append(Q(m)); dur.append(STEP_MS)
seq[0].save(OUT, save_all=True, append_images=seq[1:], duration=dur, loop=0, optimize=True, disposal=1)
print(OUT, os.path.getsize(OUT), 'bytes', len(seq), 'frames', sum(dur) / 1000, 's')
# 联系表，方便检查每一帧场景
sheet = Image.new('RGB', (S * 4, S * 3), (0, 0, 0))  # 最多 12 个场景
for i, f in enumerate(frames): sheet.paste(f, (S * (i % 4), S * (i // 4)))
sheet.save(os.path.join(SRC, '_sheet.png'))
