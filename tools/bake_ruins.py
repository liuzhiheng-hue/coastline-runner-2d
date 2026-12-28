"""从 cut_sheets.py 导出的原始透明切片烘焙冒险版旧角色。

用法：python tools/bake_ruins.py <cut 目录> [--out <sprites 目录>]
只需 Pillow。保留脚底基线和烟雾的半透明通道，所有帧统一朝右。
"""
import argparse
from pathlib import Path

from PIL import Image, ImageOps


# a / s / t 分别为 actions、state、turnaround，前缀 < 表示原画朝左。
# Boss 依次是待机、蓄力、两次重击、两种技能和狂暴。小怪各两帧移动与出手。
POSES = {
    'magma': ('boss1_rongyan', '<t1 <a2 <a1 <a4 s0 <a3 s2'),
    'void': ('boss2_xukong', '<t1 <s1 <a4 <a2 <a3 <s0 a5'),
    'drone': ('mob1_drone', '<a1 <a3 a5 a0'),
    'wolf': ('mob2_ironwolf', 'a3 a1 a0 a2'),
    'cultist': ('mob3_cultist', 'a0 a4 a1 a2'),
    'golem': ('mob4_stonegolem', 'a0 <s0 a3 a1'),
}
# 相邻格的尾尖、地裂或光束进入了切片的空白角，只处理这几个局部。
CLEAN = {
    ('magma', 'a2'): (0, 296, 32, 355),
    ('void', 's1'): (0, 0, 20, 512),
    ('drone', 'a1'): (245, 235, 301, 286),
    ('wolf', 'a0'): (333, 0, 368, 39),
}


def bake(cut, out):
    for key, (name, poses) in POSES.items():
        boss = name.startswith('boss')
        height = 340 if boss else 170
        folder = out / ('bosses' if boss else 'mobs') / key
        folder.mkdir(parents=True, exist_ok=True)
        for i, pose in enumerate(poses.split(), 1):
            code = pose.lstrip('<')
            group = {'a': 'actions', 's': 'state', 't': 'turnaround'}[code[0]]
            tag = ('r0c' if code[0] == 't' else 'c') + code[1:]
            frame = Image.open(cut / f'{name}_{group}__{group}__{tag}.png').convert('RGBA')
            if (key, code) in CLEAN:
                frame.paste((0, 0, 0, 0), CLEAN[key, code])
            if pose.startswith('<'):
                frame = ImageOps.mirror(frame)
            # 忽略几乎透明的噪点，不把原始柔边二值化。
            box = frame.getchannel('A').point(lambda x: 255 if x > 20 else 0).getbbox()
            frame = frame.crop(box)
            width = round(frame.width * height / frame.height)
            frame = frame.resize((width, height), Image.Resampling.LANCZOS)
            frame.save(folder / f'f{i:02d}.webp', 'WEBP', quality=94, method=6)
        print(key, len(poses.split()), height)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cut', type=Path)
    parser.add_argument('--out', type=Path, default=Path(__file__).resolve().parents[1] / 'assets' / 'sprites')
    args = parser.parse_args()
    bake(args.cut, args.out)
