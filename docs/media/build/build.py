"""Lay out ALL's README pictures: the clay elephant, with everything else in flat colour and clean type.

Usage: python3 build.py      (needs `pip install playwright pillow`, Google Chrome, and a connection for the font)
"""
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'readme'
INK, CREAM, MARIGOLD, VIOLET = '#241A2E', '#FFF3DC', '#FFB73F', '#5B2BD9'
PEACH, LILAC, GREEN = '#FFC6AD', '#D2C3FF', '#187A43'

BASE = '''*{box-sizing:border-box;margin:0;padding:0}body{font-family:"Bricolage Grotesque";font-weight:500;background:transparent}
#art{position:relative;overflow:hidden;border-radius:28px}#art *{position:absolute}#art .in,#art .in *,#art i,#art b,#art small,#art u{position:static}
i{font-style:normal}h1,h2,.lead,.card,.say{font-weight:800}h1,h2{letter-spacing:-.03em;line-height:.88}
img{mask-image:linear-gradient(90deg,transparent 2%,#000 15%,#000 88%,transparent 99%),linear-gradient(#000 90%,transparent);mask-composite:intersect}
.say,.card{background:#fff;color:#241A2E;line-height:1.25;white-space:nowrap}.say{border-radius:22px;padding:16px 22px;font-weight:700}
.card{border-radius:14px;padding:16px 20px 15px;font-weight:700}.card small{display:block;font-weight:500;color:#6A6272}.card u{display:block;text-decoration:none;color:#187A43;margin-top:8px}'''


def pose(name, css):
    return f'<img src="{(HERE / "poses" / (name + ".webp")).as_uri()}" style="{css}">'


def hero(dark, phone):
    back, ink, pop = (INK, CREAM, MARIGOLD) if dark else (MARIGOLD, INK, VIOLET)
    name = f'<h1 style="%s">' + '<br>'.join(f'<b style="color:{pop}">{w[0]}</b>{w[1:]}' for w in ('Agent', 'Learning', 'Loop')) + f'<b style="color:{pop};margin-left:.12em">(ALL)</b></h1>'
    lesson = '<div class=card style="%s"><small>Lesson 1</small>Keep the click handler.<u>✓ Approved by you</u></div>'
    said = '<div class=say style="%s">You forgot the click handler.</div>'
    if phone:
        return 720, 1270, back, ink, (
            pose('smug', 'width:900px;left:-86px;bottom:92px') + name % 'left:40px;top:44px;font-size:118px'
            + '<div class=lead style="left:44px;top:388px;font-size:38px;font-weight:700;letter-spacing:-.02em">Make every correction count.</div>'
            + said % 'left:44px;top:466px;font-size:27px;border-bottom-right-radius:4px' + lesson % 'left:40px;right:40px;bottom:36px;font-size:29px')
    return 1600, 760, back, ink, (
        pose('smug', 'height:770px;right:-112px;bottom:-22px;mask-image:linear-gradient(90deg,transparent 3%,#000 16%)') + name % 'left:76px;top:62px;font-size:142px'
        + '<div class=lead style="left:84px;top:488px;font-size:46px;font-weight:700;letter-spacing:-.02em">Make every correction count.</div>'
        + '<div style="left:85px;top:558px;font-size:30px;line-height:1.35">Correct your coding agent once.<br>ALL keeps the lesson.</div>'
        + '<div style="left:85px;bottom:50px;font-size:24px;font-weight:700;opacity:.8">by bstack</div>'
        + said % 'left:752px;top:44px;font-size:25px;border-bottom-right-radius:4px' + lesson % 'left:744px;bottom:44px;font-size:25px')


STEPS = [('Correct', 'oops', 'You point out what<br>your agent got wrong.'), ('Learn', 'learn', 'It writes down what<br>keeps it fixed.'),
         ('Approve', 'kept', 'You say yes, and the<br>lesson is kept.'), ('Remind', 'smug', 'Next time it matters,<br>the lesson is there.')]


def steps(dark, phone):
    backs = ('#5C3227', '#3B2A78', '#6B4710', '#2F2140') if dark else (PEACH, LILAC, MARIGOLD, '#F1E3C6')
    pops = (PEACH, LILAC, MARIGOLD, CREAM) if dark else (VIOLET,) * 4
    w, h, across, gap = (720, 1130, 2, 16) if phone else (1600, 640, 4, 18)
    pw, ph, body = (w - gap * (across - 1)) / across, (h - gap * (4 // across - 1)) / (4 // across), ''
    size, text, art = (48, 25, 455) if phone else (56, 27, 505)
    for i, (word, face, line) in enumerate(STEPS):
        body += (f'<div style="left:{i % across * (pw + gap)}px;top:{i // across * (ph + gap)}px;width:{pw}px;height:{ph}px;background:{backs[i]};border-radius:28px;overflow:hidden">'
                 + pose(face, f'width:{art}px;left:{(pw - art) / 2}px;top:{18 if phone else 24}px')
                 + f'<h2 style="left:28px;bottom:{118 if phone else 126}px;font-size:{size}px"><b style="color:{pops[i]}">{i + 1}</b> {word}</h2>'
                 + f'<div style="left:29px;bottom:32px;font-size:{text}px;line-height:1.3">{line}</div></div>')
    return w, h, 'transparent', CREAM if dark else INK, body


def habits(dark, phone):
    back, ink, pop = ('#33235E', CREAM, LILAC) if dark else (LILAC, INK, VIOLET)
    title = f'<h2 style="%s;line-height:.94">Gets to know<br><b style="color:{pop}">how you work.</b></h2>'
    line = '<div style="%s;line-height:1.35">Every lesson you keep makes<br>the next session smoother.</div>'
    kept = ['Use pnpm, not npm', 'Reuse the Button component', 'New pages go in app/']
    spots = [(44, 392, -2), (44, 476, 1.5), (44, 560, -1)] if phone else [(700, 110, -2), (664, 226, 1.5), (700, 342, -1)]
    cards = ''.join(f'<div class=card style="left:{x}px;top:{y}px;font-size:{27 if phone else 26}px;transform:rotate({r}deg)"><b style="color:{GREEN};margin-right:10px">✓</b>{s}</div>' for s, (x, y, r) in zip(kept, spots))
    if phone:
        return 720, 1210, back, ink, pose('kept', 'width:800px;left:20px;bottom:-14px') + title % 'left:40px;top:50px;font-size:92px' + line % 'left:44px;top:262px;font-size:31px' + cards
    return 1600, 600, back, ink, pose('kept', 'height:640px;right:-120px;bottom:-26px') + title % 'left:76px;top:138px;font-size:84px' + line % 'left:79px;top:330px;font-size:30px' + cards


def main():
    with sync_playwright() as p:
        page = p.chromium.launch(channel='chrome').new_page(viewport={'width': 1600, 'height': 1200}, device_scale_factor=1.6)
        for draw in (hero, steps, habits):
            for phone in (False, True):
                for dark in (False, True):
                    w, h, back, ink, body = draw(dark, phone)
                    file = HERE / 'page.html'
                    file.write_text('<!doctype html><meta charset=utf-8><link rel=stylesheet href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&display=block">'
                                    f'<style>{BASE}</style><div id=art style="width:{w}px;height:{h}px;background:{back};color:{ink}">{body}</div>')
                    page.goto(file.as_uri(), wait_until='networkidle')
                    page.evaluate('document.fonts.ready')
                    assert page.evaluate('document.fonts.check(\'800 40px "Bricolage Grotesque"\')'), 'the font did not load'
                    shot = Image.open(io.BytesIO(page.locator('#art').screenshot(omit_background=True)))
                    name = f'{draw.__name__}{"-mobile" if phone else ""}-{"dark" if dark else "light"}.webp'
                    shot.save(OUT / name, quality=88, method=6)
                    file.unlink()
                    print(name, shot.size, (OUT / name).stat().st_size // 1024, 'KB')
    mascot = Image.open(HERE / 'poses' / 'smug.webp')
    mascot.crop((230, 105, 1090, 905)).resize((430, 400), Image.LANCZOS).save(OUT / 'allephant.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
