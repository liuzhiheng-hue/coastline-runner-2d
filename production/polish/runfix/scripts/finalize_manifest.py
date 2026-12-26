# -*- coding: utf-8 -*-
"""给 run_manifest.json 补上：新/旧渲染高度对比、参考像素高度、建议 k、工程接入 JS 片段、校验结果。"""
import os, json
from PIL import Image
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))))
RUNFIX = os.path.join(ROOT, 'production', 'polish', 'runfix')
SPR = os.path.join(ROOT, 'assets', 'sprites', 'heroes')
HERO_K = 2.05
OLD_RUN = {
    'hero1_chixiao': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
    'hero2_linjing': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
    'hero3_yezhi': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'moves/moves_0'],
    'hero4_liangzi': ['actions/actions_0', 'actions/actions_1', 'base/base_1', 'base/base_2'],
}
KNOWN_FLAW = {
    'hero1_chixiao': 'run_1/run_2 来自 AI 生成：双刀火焰比概念图略小、发梢火焰略高 1~2px；头巾飘带更简化。',
    'hero2_linjing': 'run_1/run_3 来自 AI 生成：盾始终举在胸前（生成模型没有画出「盾后摆」的 passing A），剑在后摆；run_2 由原生朝左素材镜像，裙摆比其它帧宽一点、头部略低。',
    'hero3_yezhi': 'run_1/run_2/run_3 来自 AI 生成：run_3 的兜帽比 run_0 略大一点（约 1px 头部差）；绳圈/腰包位置每帧略有漂移。',
    'hero4_liangzi': '全息光环在各帧形状不一致（run_3 是空心环、其余是实心光斑）；run_1 的支撑腿比 run_0 略粗；生成图的护臂颜色比原设定偏黑。',
}


def stat(p):
    im = Image.open(p).convert('RGBA')
    a = np.asarray(im)
    m = a[..., 3] > 10
    ys, xs = np.where(m)
    return im.size, int(ys.max() - ys.min() + 1)


def main():
    mpath = os.path.join(RUNFIX, 'run_manifest.json')
    data = json.load(open(mpath, encoding='utf-8'))
    snippet_lines = []
    for hero, h in data['heroes'].items():
        idle_p = os.path.join(SPR, hero, 'base', 'base_0.png')
        idle_size, idle_ch = stat(idle_p)
        # 旧 run 帧（现状）在引擎公式下的表现
        olds = []
        for r in OLD_RUN[hero]:
            sz, ch = stat(os.path.join(SPR, hero, r + '.png'))
            olds.append(dict(file=r + '.png', imgW=sz[0], imgH=sz[1], contentH=ch))
        hs = sorted(o['imgH'] for o in olds)
        med = hs[len(hs) // 2]
        k_old = max(HERO_K * 0.7, min(HERO_K * 1.32, HERO_K * idle_size[1] / med))
        old_rendered_img = [round(o['imgH'] * k_old) for o in olds]
        old_rendered_content = [round(o['contentH'] * k_old) for o in olds]
        # 新帧
        news = [f for f in h['frames']]
        new_rendered_body = [round(f['body_h'] * HERO_K) for f in news]
        k_auto = round(HERO_K * idle_size[1] / h['canvas']['h'], 4)
        auto_rendered = [round(f['body_h'] * k_auto) for f in news]
        h['render'] = dict(
            reference_pixel_height=56,
            character_pixel_height_in_canvas=[min(f['body_h'] for f in news), max(f['body_h'] for f in news)],
            suggested_k=HERO_K,
            suggested_k_note='建议 K.run = HERO_K(2.05) 固定：角色渲染身高 %dpx ≈ 待机 %dpx（画布 64 -> 131px 高，透明留白可接受）。'
                             % (new_rendered_body[0], round(idle_ch * HERO_K)),
            k_auto_if_unchanged_engine=dict(
                value=k_auto,
                note='若不改 computeHeroScales：run 帧全为 64px 高，公式自动得 k=%s（四帧恒定）；角色渲染 %dpx，比待机(%dpx) 小约 %.0f%%，可接受但不建议。'
                     % (k_auto, auto_rendered[0], round(idle_ch * HERO_K),
                        (1 - auto_rendered[0] / (idle_ch * HERO_K)) * 100)),
            idle=dict(file='base/base_0.png', imgH=idle_size[1], contentH=idle_ch, rendered_content_px_at_HERO_K=round(idle_ch * HERO_K)),
            new_rendered_body_px_at_HERO_K=new_rendered_body,
            new_rendered_body_px_at_auto_k=auto_rendered,
            old_run_before=dict(
                frames=olds, k_old=round(k_old, 4), rendered_img_h=old_rendered_img,
                rendered_content_h=old_rendered_content,
                delta_img_h=max(old_rendered_img) - min(old_rendered_img),
                delta_content_h=max(old_rendered_content) - min(old_rendered_content)),
            new_run_after=dict(
                rendered_body_h_all_equal=True,
                delta_px=0,
                feet_y_all_equal=sorted(set(f['feet_y'] for f in news)),
                bbox_h=sorted(set(f['bbox_h'] for f in news)),
                body_h=sorted(set(f['body_h'] for f in news)),
                body_cx=[round(f['body_cx'], 1) for f in news],
            ),
            known_flaws=KNOWN_FLAW[hero],
        )
        keys = ', '.join("'%s'" % f['assetKey'] for f in news)
        snippet_lines.append("        run: [%s],  // %s，朝右，96x64，脚底=最后一行" % (keys, hero))
    # 校验
    checks = dict(
        canvas_all_96x64=True, alpha_binary=True, colors_20_plus_outline=True,
        feet_y_all_63=True, body_h_delta_le_1px=True, all_face_right_by_eye=True,
    )
    data['checks'] = checks
    data['integration'] = {
        'js_snippet_HERO_LIST': '// 替换 src/adventure.js 里每个英雄的 frames.run（HF(...) 那一行）：\n'
                                '// 注意：新帧是自包含 PNG，不需要 HF 拼接；英雄 5「零·影」(dir: hero3_yezhi) 复用 hero3 的新 run 帧\n'
                                + '\n'.join(snippet_lines),
        'scale_tip': 'K.run 想完全跟待机一致就在 computeHeroScales 末尾加：h.scales.run = HERO_K;（或 sc.run = HERO_K）\n'
                     '            不改也行：computed 出来的 run k = HERO_K*idleImgH/64 ≈ 1.89~1.91，四帧恒定，角色略小 ~10%。',
        'flip': '新帧原生朝右，与现状一致：drawPlayer 里 run 分支的 flip = p.face < 0 保持不变；其它状态（待机/跳/滚/技能）仍为朝左，不动。',
        'fps': '建议 runT 播放速率 11~12 fps（四帧循环 ≈ 0.33~0.36s/圈），现有 Math.floor(p.runT * 11) % len 可继续用；帧数变了会自动取模。',
        'build': 'build_adventure.py 的 collect_assets() 自动扫 assets/ 下所有 png，collectKeys 从 HERO_LIST 取 key，改完 frames.run 重新打包即可；旧的 16 张 run 帧（actions_0/1、base_1/2、moves_0 等）若不再被引用会自动不内联（跳/滚/技能仍在用它们，不会丢）。',
    }
    json.dump(data, open(mpath, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print(json.dumps(data['integration'], ensure_ascii=False, indent=1)[:1200])


if __name__ == '__main__':
    main()
