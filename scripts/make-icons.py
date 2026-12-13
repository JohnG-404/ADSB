# Gera os ícones da extensão (public/icon/*.png) a partir de um desenho simples:
# escudo branco sobre fundo escuro, com uma faixa diagonal (bloqueio).
# Uso: python3 scripts/make-icons.py
from PIL import Image, ImageDraw

S = 1024
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
d.rounded_rectangle([32, 32, S - 32, S - 32], radius=220, fill=(24, 32, 48, 255))

# Escudo
cx = S / 2
shield = [
    (cx, 170), (cx + 300, 270), (cx + 300, 520),
    (cx + 260, 660), (cx + 160, 780), (cx, 870),
    (cx - 160, 780), (cx - 260, 660), (cx - 300, 520), (cx - 300, 270),
]
d.polygon(shield, fill=(245, 247, 250, 255))

# Faixa diagonal de bloqueio
d.line([(cx - 210, 300), (cx + 210, 760)], fill=(240, 80, 70, 255), width=110)

for size in (16, 32, 48, 96, 128):
    img.resize((size, size), Image.LANCZOS).save(f'public/icon/{size}.png')
img.resize((512, 512), Image.LANCZOS).save('assets/icon-512.png')
print('ícones gerados')
