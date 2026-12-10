"""Build _data/brk_holdings.json: Berkshire's year-end common stock holdings, 1977-2024.

1977-2021: the holdings table in each Berkshire letter (_posts/Buffett/*berkshire-YYYY.md).
2022-2024: the letters stopped printing the table, so the year-end 13F-HR filings are used
(SEC EDGAR information tables, values below), minus Kraft Heinz, which the letters always
left out (equity method). The Japanese trading houses are not in 13F; 2023 and 2024 come
from the letters. Run from the repo root:  python tools/build_brk_holdings.py
"""
import collections
import glob
import json
import re

POSTS = '_posts/Buffett/*berkshire-*.md'
OUT = '_data/brk_holdings.json'


def cells(line):
    return [c.strip() for c in line.strip().strip('|').split('|')]


def num(s):
    return float(re.sub(r'[^\d.]', '', s)) if re.search(r'\d', s) else None


def parse_letter(path):
    """Return the year-end table: named rows, 'other' row and total, values in $M."""
    lines = open(path, encoding='utf-8').read().split('\n')
    best = None
    for i, l in enumerate(lines):
        if l.startswith('|') and re.search(r'(持股|股数|股份数)', l) and '市值' in l:
            j, rows = i + 2, []
            while j < len(lines) and lines[j].startswith('|'):
                rows.append((j + 1, lines[j]))
                j += 1
            if not best or len(rows) > len(best[2]):
                best = (i, l, rows)
    if not best:
        return None
    i, hdr, rows = best
    h = cells(hdr)
    ctx = ' '.join(lines[max(0, i - 6):i]) + hdr
    unit = 1.0 if '百万' in ctx else 0.001
    if '千美元' in hdr:
        unit = 0.001
    if '百万' in hdr:
        unit = 1.0
    si = next(k for k, c in enumerate(h) if re.search(r'(持股|股数|股份数)', c))
    ni = next((k for k, c in enumerate(h) if '公司' in c), si + 1)
    mi = max(k for k, c in enumerate(h) if '市值' in c)
    ci = next((k for k, c in enumerate(h) if '成本' in c), None)
    named, other, total = [], None, None
    for ln, r in rows:
        c = cells(r)
        if len(c) <= mi:
            continue
        label, mv = ' '.join(c[:mi]), num(c[mi])
        if mv is None:
            continue
        mv *= unit
        sh = re.sub(r'[^\d]', '', c[si])
        if re.search(r'其他|其它|其余', label):
            other = mv
        elif re.search(r'总计|股票投资合计|普通股合计|按市值计算的普通股|总额', label):
            total = mv
        elif re.search(r'合计|小计', label) and not sh:
            pass
        elif sh:
            cost = num(c[ci]) * unit if ci is not None and ci < len(c) and num(c[ci]) is not None else None
            named.append((c[ni], int(sh), mv, cost))
    s = sum(x[2] for x in named)
    return dict(named=named, other=other, total=total if total else s + (other or 0), line=i + 1)


# keyword -> display name (first match wins)
ALIASES = [
    ('可口可乐', '可口可乐'), ('Coca', '可口可乐'), ('苹果', '苹果'), ('Apple', '苹果'),
    ('美国运通', '美国运通'), ('American Express', '美国运通'), ('富国', '富国银行'), ('Wells Fargo', '富国银行'),
    ('美国银行', '美国银行'), ('Bank of America', '美国银行'), ('吉列', '吉列'), ('Gillette', '吉列'),
    ('盖可', 'GEICO'), ('GEICO', 'GEICO'), ('政府员工保险', 'GEICO'), ('华盛顿邮报', '华盛顿邮报'), ('Washington Post', '华盛顿邮报'),
    ('大都会', '大都会/ABC'), ('Capital Cities', '大都会/ABC'), ('IBM', 'IBM'), ('国际商业机器', 'IBM'),
    ('房地美', '房地美'), ('Freddie', '房地美'), ('联邦住', '房地美'), ('宝洁', '宝洁'), ('Procter', '宝洁'),
    ('穆迪', '穆迪'), ('Moody', '穆迪'), ('沃尔玛', '沃尔玛'), ('Wal-Mart', '沃尔玛'), ('雪佛龙', '雪佛龙'), ('Chevron', '雪佛龙'),
    ('合众银行', '合众银行'), ('U.S. Bancorp', '合众银行'), ('US Bancorp', '合众银行'), ('U.S.Bancorp', '合众银行'),
    ('卡夫', '卡夫食品'), ('Kraft', '卡夫食品'), ('比亚迪', '比亚迪'), ('BYD', '比亚迪'),
    ('特许通讯', '特许通讯'), ('Charter', '特许通讯'), ('Verizon', '威瑞森'), ('威瑞森', '威瑞森'),
    ('纽约梅隆', '纽约梅隆银行'), ('Mellon', '纽约梅隆银行'), ('高盛', '高盛'), ('Goldman', '高盛'),
    ('达维塔', '达维塔'), ('DaVita', '达维塔'), ('通用汽车', '通用汽车'), ('General Motors', '通用汽车'),
    ('康菲', '康菲石油'), ('ConocoPhillips', '康菲石油'), ('强生', '强生'), ('Johnson', '强生'),
    ('赛诺菲', '赛诺菲'), ('Sanofi', '赛诺菲'), ('慕尼黑再保险', '慕尼黑再保险'), ('Munich', '慕尼黑再保险'),
    ('乐购', '乐购'), ('Tesco', '乐购'), ('浦项', '浦项制铁'), ('POSCO', '浦项制铁'), ('中国石油', '中国石油'), ('PetroChina', '中国石油'),
    ('伊藤忠', '日本五大商社'), ('Itochu', '日本五大商社'), ('ITOCHU', '日本五大商社'), ('三井', '日本五大商社'),
    ('Mitsui', '日本五大商社'), ('三菱', '日本五大商社'), ('Mitsubishi', '日本五大商社'),
    ('迪士尼', '迪士尼'), ('Disney', '迪士尼'), ('通用食品', '通用食品'), ('General Foods', '通用食品'),
    ('联合出版', '联合出版'), ('Affiliated Publications', '联合出版'), ('Interpublic', 'Interpublic'),
    ('奥美', '奥美'), ('Ogilvy', '奥美'), ('SAFECO', 'SAFECO'), ('雷诺', '雷诺兹'), ('Reynolds', '雷诺兹'),
    ('时代公司', '时代公司'), ('Time, Inc', '时代公司'), ('Times Mirror', '时代镜报'), ('时代镜报', '时代镜报'),
    ('Handy', 'Handy & Harman'), ('Media General', 'Media General'),
    ('美国广播', 'ABC'), ('American Broadcasting', 'ABC'), ('凯撒', '凯撒铝业'), ('Kaiser', '凯撒铝业'),
    ('Knight-Ridder', '奈特-里德'), ('Woolworth', '伍尔沃斯'), ('Pinkerton', '平克顿'), ('Aluminum Company', '美铝'),
    ('克利夫兰', '克利夫兰-克利夫斯'), ('Cleveland-Cliffs', '克利夫兰-克利夫斯'),
    ('西南航空', '西南航空'), ('Southwest', '西南航空'), ('达美', '达美航空'), ('Delta', '达美航空'),
    ('联合大陆', '联合航空'), ('United Continental', '联合航空'), ('Visa', 'Visa'), ('维萨', 'Visa'),
    ('摩根大通', '摩根大通'), ('JPMorgan', '摩根大通'), ('USG', 'USG'), ('白山', '白山保险'), ('White Mountains', '白山保险'),
    ('安海斯', '百威'), ('Anheuser', '百威'), ('H&R', 'H&R Block'), ('M&T', 'M&T银行'), ('甘尼特', '甘尼特'), ('Gannett', '甘尼特'),
    ('PNC', 'PNC银行'), ('健力士', '健力士'), ('Guinness', '健力士'), ('通用动力', '通用动力'), ('General Dynamics', '通用动力'),
    ('菲利普斯', '菲利普斯66'), ('Phillips', '菲利普斯66'), ('迪尔', '迪尔'), ('Deere', '迪尔'), ('埃克森', '埃克森'), ('Exxon', '埃克森'),
    ('旅行者', '旅行者集团'), ('Travelers', '旅行者集团'), ('艾伯维', '艾伯维'), ('AbbVie', '艾伯维'), ('默克', '默克'), ('Merck', '默克'),
    ('AT&T', 'AT&T'), ('DIRECTV', 'DirecTV'), ('DirecTV', 'DirecTV'), ('HCA', 'HCA'), ('Ameriprise', 'Ameriprise'),
    ('瑞士再保险', '瑞士再保险'), ('Swiss Re', '瑞士再保险'), ('麦当劳', '麦当劳'), ('McDonald', '麦当劳'),
    ('伯灵顿', '伯灵顿北方'), ('Burlington', '伯灵顿北方'), ('比阿特丽斯', '比阿特丽斯食品'), ('Beatrice', '比阿特丽斯食品'),
]


def canon(name):
    for k, c in ALIASES:
        if k in name:
            return c
    return re.sub(r'\s*[\(（].*$', '', name).strip() or name


SECTORS = [  # bottom of the stack first
    ('消费品', ['可口可乐', '吉列', '宝洁', '卡夫食品', '通用食品', '雷诺兹', '比阿特丽斯食品', '百威', '健力士', '麦当劳',
             '沃尔玛', '乐购', '克罗格', '伍尔沃斯', '亚马逊', '星座品牌', 'H&R Block']),
    ('银行与金融', ['富国银行', '美国运通', '美国银行', '合众银行', '摩根大通', '高盛', '纽约梅隆银行', '房地美', 'PNC银行',
               'M&T银行', '花旗', '第一资本', 'Ally', 'Visa', '万事达', '穆迪', 'Ameriprise', '国民底特律银行']),
    ('保险', ['GEICO', 'SAFECO', '克拉姆与福斯特', '白山保险', '慕尼黑再保险', '瑞士再保险', '旅行者集团', '安达保险', '怡安']),
    ('传媒与广告', ['华盛顿邮报', '大都会/ABC', 'ABC', 'Interpublic', '奥美', '奈特-里德', 'Media General', '联合出版', '时代公司',
               '时代镜报', '甘尼特', '迪士尼', 'Liberty Media', '特许通讯', '派拉蒙', 'Sirius XM', 'DirecTV', '全国学生营销', '平克顿']),
    ('能源与工业', ['雪佛龙', '西方石油', '埃克森', '康菲石油', '菲利普斯66', '中国石油', '阿美拉达·赫斯', '日本五大商社', '比亚迪',
               '美铝', '凯撒铝业', '浦项制铁', '克利夫兰-克利夫斯', '通用动力', '伯灵顿北方', 'USG', '迪尔', '通用汽车',
               'Handy & Harman', '西北工业公司', '利尔-西格勒', 'GATX公司', '阿卡塔公司', '达美航空', '西南航空', '联合航空']),
    ('科技与通信', ['苹果', 'IBM', '威瑞森', 'AT&T', '惠普', 'VeriSign', 'Snowflake', '动视暴雪']),
    ('医疗', ['强生', '赛诺菲', '达维塔', 'HCA', '艾伯维', '默克', '麦克森']),
]
SECTOR_OF = {c: s for s, cs in SECTORS for c in cs}

# 13F-HR year-end information tables, USD millions and shares, Kraft Heinz removed.
# 2022: sec.gov/Archives/edgar/data/1067983/000095012323002585/20651.xml (total $299,007.6M)
# 2023: sec.gov/Archives/edgar/data/1067983/000095012324002518/30197.xml (total $347,358.1M)
# 2024: sec.gov/Archives/edgar/data/1067983/000095012325002701/39042.xml (total $267,175.5M)
F13 = {
    2022: (299007.6 - 13256.6, {
        '苹果': (116305.0, 895136175), '美国银行': (33454.5, 1010100606), '雪佛龙': (29252.5, 162975771),
        '可口可乐': (25444.0, 400000000), '美国运通': (22400.5, 151610700), '西方石油': (12242.2, 194351650),
        '穆迪': (6873.5, 24669778), '动视暴雪': (4035.5, 52717075), 'Liberty Media': (2946.7, 0), '惠普': (2807.3, 104476035),
        '达维塔': (2695.3, 36095570), 'VeriSign': (2632.8, 12815613), '花旗': (2494.7, 55155797), '克罗格': (2229.0, 50000000),
        'Visa': (1723.9, 8297460), '通用汽车': (1682.0, 50000000), '派拉蒙': (1580.6, 93637189), '万事达': (1386.3, 3986648),
        '怡安': (1319.4, 4396000), '特许通讯': (1298.4, 3828941), '纽约梅隆银行': (1141.2, 25069867), '麦克森': (1071.2, 2855514)}),
    2023: (347358.1 - 12042.0, {
        '苹果': (174347.5, 905560000), '美国银行': (34776.1, 1032852006), '美国运通': (28402.7, 151610700),
        '可口可乐': (23572.0, 400000000), '雪佛龙': (18808.1, 126093326), '西方石油': (14552.3, 243715804),
        '穆迪': (9635.0, 24669778), '达维塔': (3781.4, 36095570), 'Liberty Media': (2912.6, 0), '花旗': (2841.8, 55244797),
        'VeriSign': (2639.5, 12815613), '克罗格': (2285.5, 50000000), 'Visa': (2160.2, 8297460), '万事达': (1700.3, 3986648),
        '第一资本': (1635.2, 12471030), '亚马逊': (1519.4, 10000000), '特许通讯': (1488.2, 3828941), 'Snowflake': (1218.9, 6125376),
        '怡安': (1193.2, 4100000), 'Ally': (1012.7, 29000000)}),
    2024: (267175.5 - 10000.2, {
        '苹果': (75126.0, 300000000), '美国运通': (44996.5, 151610700), '美国银行': (29896.3, 680233587),
        '可口可乐': (24904.0, 400000000), '雪佛龙': (17179.5, 118610534), '西方石油': (13053.1, 264178414),
        '穆迪': (11677.9, 24669778), '安达保险': (7469.4, 27033784), '达维塔': (5398.1, 36095570), '克罗格': (3057.5, 50000000),
        'VeriSign': (2746.7, 13271457), 'Sirius XM': (2678.3, 117468573), 'Visa': (2622.3, 8297460), '亚马逊': (2193.9, 10000000),
        '万事达': (2099.2, 3986648), 'Liberty Media': (1705.2, 0), '怡安': (1472.6, 4100000), '第一资本': (1328.5, 7450000),
        '星座品牌': (1243.0, 5624324), 'Ally': (1044.3, 29000000), '花旗': (1030.5, 14639502)}),
}
# Japanese trading houses, $M: 2024 letter gives $23.5B; 2023 letter gives an $8B unrealised gain = 61%.
JAPAN = {2023: 21100.0, 2024: 23500.0}
# share-count events that are not trades: (company, year) -> factor applied to the previous count
SPLITS = {('可口可乐', 1990): 2, ('可口可乐', 1992): 2, ('可口可乐', 1996): 2, ('可口可乐', 2012): 2, ('GEICO', 1992): 5,
          ('富国银行', 1998): 10, ('富国银行', 2006): 2, ('美国运通', 2000): 3, ('苹果', 2020): 4}
NO_SHARE_COMPARE = {'日本五大商社', 'Liberty Media'}  # several issuers / classes summed


def main():
    years = {}
    for path in sorted(glob.glob(POSTS)):
        y = int(re.search(r'(\d{4})\.md$', path).group(1))
        if y < 1977:
            continue
        t = parse_letter(path)
        if not t:
            continue
        agg = collections.defaultdict(lambda: [0.0, 0, 0.0])
        for name, sh, mv, cost in t['named']:
            c = canon(name)
            agg[c][0] += mv
            agg[c][1] += sh
            agg[c][2] = None if cost is None or agg[c][2] is None else agg[c][2] + cost
        slug = re.search(r'(buffett-berkshire-\d{4})', path).group(1)
        years[y] = dict(total=t['total'], partial=t['other'] is None, src='letter', url='/posts/%s/' % slug,
                        h={k: (v[0], v[1], v[2]) for k, v in agg.items()})
    for y, (total, h) in F13.items():
        h = dict(h)
        if y in JAPAN:
            h['日本五大商社'] = (JAPAN[y], 0, None)
            total += JAPAN[y]
        years[y] = dict(total=total, partial=False, src='13F', url='', h={k: (v[0], v[1], None) for k, v in h.items()})

    ys = sorted(years)
    unknown = sorted({c for y in ys for c in years[y]['h'] if c not in SECTOR_OF})
    if unknown:
        print('no sector:', ', '.join(unknown))
    peak = collections.Counter()
    for y in ys:
        for c, (mv, _, _) in years[y]['h'].items():
            peak[c] = max(peak[c], mv)
    order = []
    for s, cs in SECTORS:
        order += sorted([c for c in peak if SECTOR_OF.get(c) == s], key=lambda c: -peak[c])
    order += sorted([c for c in peak if c not in SECTOR_OF], key=lambda c: -peak[c])

    acts = {}
    for c in order:
        for i, y in enumerate(ys):
            cur = years[y]['h'].get(c)
            prev = years[ys[i - 1]]['h'].get(c) if i else None
            a = None
            if cur and not prev and i:
                a = ['new', 0]
            elif prev and not cur:
                a = ['exit', 0]
            elif cur and prev and c not in NO_SHARE_COMPARE:
                ch = cur[1] / SPLITS.get((c, y), 1) / prev[1] - 1 if cur[1] and prev[1] else None
                if cur[2] and prev[2]:
                    # letter years: the cost column tells a trade from a split
                    # (shares flat = cost drift, not a trade; shares and cost far apart = a split or
                    # conversion inside the change, so the share percentage is not shown)
                    cr = cur[2] / prev[2] - 1
                    flat = ch is not None and abs(ch) <= 0.03
                    if abs(cr) > 0.03 and not flat:
                        up = cr > 0
                        same = ch is not None and (ch > 0) == up and 0.55 < (1 + ch) / (1 + cr) < 1.8
                        a = ['add' if up else 'cut', round(ch * 100) if same else None]
                elif ch is not None and abs(ch) > 0.03:
                    a = ['add' if ch > 0 else 'cut', round(ch * 100)]
            if a:
                acts.setdefault(c, {})[y] = a
    # Japan: 2022 has no figure, so neither an exit in 2022 nor a re-entry in 2023
    acts.get('日本五大商社', {}).pop(2022, None)
    acts.get('日本五大商社', {}).pop(2023, None)

    out = dict(
        years=ys,
        sectors=[s for s, _ in SECTORS],
        companies=[dict(n=c, s=SECTOR_OF.get(c, '其他')) for c in order],
        total=[round(years[y]['total'] / 1000, 3) for y in ys],
        partial=[years[y]['partial'] for y in ys],
        src=[years[y]['src'] for y in ys],
        url=[years[y]['url'] for y in ys],
        mv=[[round(years[y]['h'].get(c, (0, 0, 0))[0] / 1000, 3) for c in order] for y in ys],
        sh=[[years[y]['h'].get(c, (0, 0, 0))[1] for c in order] for y in ys],
        act={c: {str(y): a for y, a in v.items()} for c, v in acts.items()},
    )
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    for y in ys:
        named = sum(v[0] for v in years[y]['h'].values())
        print(y, years[y]['src'], 'total %.2fB' % (years[y]['total'] / 1000), 'named %.2fB' % (named / 1000),
              'partial' if years[y]['partial'] else '')


if __name__ == '__main__':
    main()
