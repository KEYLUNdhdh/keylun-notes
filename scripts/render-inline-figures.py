"""Generate original inline figures. Python 3.10+, Pillow, Microsoft YaHei, Consolas.
Pass the official cap_set/n8_size512.txt from google-deepmind/funsearch at
cc53f274237d7ab05c19df939edbc1f9616a7c19 as the first argument.
"""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
from itertools import combinations, product
from functools import lru_cache
from math import pi, sin, cos, atan2
import sys, json, os

ROOT = Path(__file__).resolve().parents[1] / 'public/assets/posts'
fonts = Path(os.environ.get('COVER_FONTS', 'C:/Windows/Fonts'))
W, S = 1000, 2
white, muted, grid, panel = '#f4f8ff','#aec2da','#314360','#1b2b44'
cyan, purple, gold, coral, mint = '#65e5ff','#bfabff','#ffcf76','#ff8d87','#63ecc2'
ink = '#101c33'

@lru_cache(None)
def font(n,b):
    return ImageFont.truetype(str(fonts / ['msyh.ttc','msyhbd.ttc','consolab.ttf'][b]),n*S)

def label(x,y,t,n=26,c=white,b=1,a='mm'):
    ft=font(n,b)
    bb=d.textbbox((x*S,y*S),str(t),font=ft,anchor=a)
    assert bb[0]>=0 and bb[2]<=W*S and bb[1]>=0 and bb[3]<=img.height, (t,bb)
    d.text((x*S,y*S),str(t),font=ft,fill=c,anchor=a)

def box(x,y,w,h,c=panel,r=14,edge=None):
    d.rounded_rectangle((x*S,y*S,(x+w)*S,(y+h)*S),r*S,c,edge,2*S)

def circle(x,y,r,c):
    d.ellipse(((x-r)*S,(y-r)*S,(x+r)*S,(y+r)*S),c)

def line(coords,c=grid,w=3):
    d.line([(S*x,S*y) for x,y in coords],c,w*S,joint='curve')

def arrow(coords,c=muted,w=3):
    line(coords,c,w)
    (u,v),(x,y)=coords[-2:]
    t=atan2(y-v,x-u)
    d.polygon([(x*S,y*S)]+[((x-14*cos(t+a))*S,(y-14*sin(t+a))*S) for a in [.51,-.51]],c)

def node(x,y,w,t,c=white,n=26):
    box(x-w/2,y-31,w,62,panel,13,c)
    label(x,y,t,n,c)

def start(k,title,h):
    global img,d,num,accent
    num=k
    accent=purple if series=='funsearch' else mint
    img=Image.new('RGB',(W*S,h*S),'#111931' if series=='funsearch' else '#0b202b')
    d=ImageDraw.Draw(img)
    box(32,29,66,48,accent,10)
    label(65,53,f'{k:02}',29,ink,2)
    label(120,52,title,33,white,1,'lm')
    line([(32,102),(968,102)])
    for i,c in enumerate([accent,cyan,gold]):
        circle(900+27*i,52,6,c)

def save():
    folder=ROOT/series
    folder.mkdir(exist_ok=True,parents=True)
    img.resize((1500,img.height*3//4),Image.Resampling.LANCZOS).save(folder/f'{num:02}.webp',quality=94,method=6)

def legend(x,y,t,c):
    circle(x,y,8,c)
    label(x+19,y,t,23,muted,0,'lm')

series='funsearch'
points=[tuple(json.loads(l)) for l in Path(sys.argv[1]).read_text().splitlines() if l.strip()]
def third(a,b):
    return tuple((-x-y)%3 for x,y in zip(a,b))
def greedy(n,key):
    selected,blocked=[],set()
    for p in sorted(product(range(3),repeat=n),key=key,reverse=True):
        if p not in blocked:
            blocked.update(third(p,q) for q in selected)
            selected.append(p)
    return selected
assert len(set(points))==len(points)==512
assert all(len(p)==8 and set(p)<={0,1,2} for p in points)
assert len({third(a,b) for a,b in combinations(points,2)}-set(points))==6049
base=greedy(8,lambda p:0)
assert len(base)==256
start(1,'同样是贪心，两种八维构造',650)
for i,(data,name,c) in enumerate([(base,'字典序',cyan),(points,'FunSearch',gold)]):
    x=60+i*490
    label(x+196,150,f'{name}   ·   {len(data)} 个点',28,c)
    box(x-6,188,405,405,'#081327',7)
    for j in range(0,82,9):
        line([(x+j*4.85,194),(x+j*4.85,587)],grid,1)
        line([(x,194+j*4.85),(x+393,194+j*4.85)],grid,1)
    for p in data:
        u,v=(int(''.join(map(str,q)),3) for q in (p[:4],p[4:]))
        box(x+4.85*u,194+4.85*v,4.4,4.4,c,0)
label(500,619,'每格对应一个向量，前四位作列、后四位作行，均按三进制排列',23,muted,0)
save()

def board(x,y,sel,banned=(),step=82):
    for j in range(3):
        for k in range(3):
            p=(j,k)
            color=cyan if p in sel else coral if p in banned else grid
            box(x+k*step-step*.4,y+j*step-step*.4,step*.8,step*.8,color,11)
            label(x+k*step,y+j*step,f'{j}{k}',int(step*.41),ink if color!=grid else muted,2)

start(2,'每选入一个点，哪些位置会被禁用？',528)
seq=greedy(2,lambda p:0)
for i in range(3):
    prefix=seq[:i+2]
    banned={third(a,b) for a,b in combinations(prefix,2)}
    x=186+314*i
    label(x,154,'选入 '+''.join(map(str,prefix[-1])),27)
    board(x-80,221,prefix,banned,80)
    if i<2: arrow([(316+i*314,301),(368+i*314,301)])
legend(263,475,'已选',cyan)
legend(445,475,'禁用',coral)
legend(628,475,'待选','#566783')
save()

start(3,'两个评分函数，同样拿到 4 分',530)
other=greedy(2,lambda p:p.count(2)==1)
assert len(other)==4 and not set(other)&set(seq)
for i,(s,t) in enumerate([(seq,'所有点同分'),(other,'先选恰有一个 2 的点')]):
    x=261+478*i
    label(x,156,t,26)
    board(x-85,228,s,step=85)
    label(x,474,'选中 4 个',26,cyan)
line([(500,140),(500,485)])
save()

start(4,'一次程序搜索，谁在给谁打分？',540)
for x,y,t,sub,c in [(187,208,'程序库','同岛抽取两版函数',purple),(500,208,'语言模型','续写新版本',gold),(813,208,'优先级函数','给每一个点打分',cyan),(813,396,'贪心构造','按顺序选合法点',cyan),(500,396,'评测器','按集合大小打分',mint),(187,396,'分组入库','保留有效程序',purple)]:
    box(x-128,y-58,256,116)
    label(x,y-21,t,28,c)
    label(x,y+23,sub,23,white,0)
for x in (187,500):
    arrow([(x+136,208),(x+177,208)])
    arrow([(x+177,396),(x+136,396)])
arrow([(813,275),(813,330)],cyan)
arrow([(187,330),(187,275)],purple)
label(500,496,'模型参数固定，下一轮看到的示例会变。',23,muted,0)
save()

start(5,'把八个坐标沿 0 和 4 对折',598)
p=next(v for v in points if all(v) and sum(v[i]==v[-i] for i in range(1,4))==2)
coords=[(279+180*sin(i*pi/4),343-180*cos(i*pi/4)) for i in range(8)]
line(coords+[coords[0]],grid,5)
line([coords[0],coords[4]],muted)
for i in range(1,4):
    match=p[i]==p[-i]
    color=mint if match else coral
    line([coords[i],coords[-i]],color,5)
    y=163+75*i
    label(574,y,i,26,muted)
    label(672,y,8-i,26,muted)
    arrow([(599,y),(647,y)])
    arrow([(647,y),(599,y)])
    label(823,y,f'{p[i]} {"=" if match else "≠"} {p[-i]}',30,color)
for i,(x,y) in enumerate(coords):
    circle(x,y,32,grid)
    label(x,y,i,29)
label(738,158,'示例   '+''.join(map(str,p)),28,gold)
label(738,483,'两对相等，r = 2',28,mint)
label(738,533,'圆周数字表示下标',22,muted,0)
save()

start(6,'512 个点，按非零位数和镜像对数分组',518)
for i,col in enumerate([purple,cyan,gold,coral]):legend(226+i*165,149,f'r = {i}',col)
for j,w in enumerate([4,5,8]):
    x,y=176,212+98*j
    label(94,y+30,f'w = {w}',27)
    counts=[sum(8-p.count(0)==w and sum(p[t]==p[-t] for t in range(1,4))==r for p in points) for r in range(4)]
    for n,col in zip(counts,[purple,cyan,gold,coral]):
        if n:
            box(x,y,n*2.6-3,60,col,7)
            label(x+n*1.3,y+30,n,28,ink,2)
            x+=n*2.6
    label(909,y+30,sum(counts),30)
save()

start(7,'物品依次到达 6、7、2、3、2',634)
for i,stages in enumerate([[[[6],[7,2]],[[6,3],[7,2]],[[6,3],[7,2],[2]]],[[[6,2],[7]],[[6,2],[7,3]],[[6,2,2],[7,3]]]]):
    y=181+i*220
    label(107,y+66,['Best Fit','另一选择'][i],25,[coral,mint][i])
    for j,bins in enumerate(stages):
        cx=306+j*260
        if not i:label(cx,143,['放入 2','再放 3','最后放 2'][j],24)
        for k,items in enumerate(bins):
            x=cx+(k-(len(bins)-1)/2)*66-29
            box(x,y,58,160,grid,5)
            bottom=y+160
            for m,val in enumerate(items):
                bottom-=val*16
                c=gold if val==2 and (j==0 or (k==1-i and m==1)) else cyan if val>3 else purple
                box(x,bottom+1,58,val*16-2,c,4)
                label(x+29,bottom+val*8,val,22,ink,2)
        if j<2:arrow([(cx+88,y+80),(cx+154,y+80)])
line([(44,371),(952,371)])
legend(189,600,'第三件物品',gold)
legend(440,600,'剩余空间',grid)
label(771,600,'每箱容量 10',23,muted)
save()

start(8,'超过离线下界的箱数比例',548)
for i,(name,c) in enumerate([('First Fit',muted),('Best Fit',purple),('FunSearch',gold)]):legend(226+i*205,150,name,c)
for i,(name,values) in enumerate([('OR1',[6.42,5.81,5.3]),('OR4',[5.23,4.94,2.47]),('Weibull 5k',[4.23,3.98,.68]),('Weibull 100k',[4,3.79,.03])]):
    x=143+237*i
    for j,(v,c) in enumerate(zip(values,[muted,purple,gold])):
        xx=x+(j-1)*68
        box(xx-22,436-v*32,44,v*32,c,0)
        label(xx,410-v*32,f'{v:.2f}',23,c,2)
    line([(x-101,440),(x+101,440)])
    label(x,474,name,24)
label(500,517,'单位为 %，越低越好   ·   FunSearch 表 1 节选',21,muted,0)
save()

series='agent-env'
start(1,'周五都有读书会，哪一个才算改期？',524)
for i,(t,c) in enumerate([('新建了一场',coral),('移动原日程',mint)]):
    x=39+i*480
    box(x,134,442,345,panel,22)
    label(x+221,181,t,28,c)
    line([(x+221,226),(x+221,440)])
    for j,day in enumerate(['周四','周五']):
        xx=x+111+j*220
        label(xx,251,day,25,muted)
        if i and not j:
            label(xx,361,'空闲',27,muted)
        else:
            box(xx-90,300,180,123,c)
            label(xx,337,'15:00',30,ink,2)
            label(xx,385,'读书会 '+('C' if j and not i else 'A'),25,ink)
save()

start(2,'看见相同的信息，能分清两个世界吗？',490)
box(52,140,352,297)
label(228,190,'助手能看到的日历',27)
for i,name in enumerate(['图论组','优化组']):
    y=265+i*87
    node(228,y,289,name+'   周四 15:00',cyan,24)
    arrow([(408,290),(503,290),(503,207+i*162),(591,207+i*162)])
    node(771,207+i*162,340,'用户想改'+name,gold,27)
label(775,290,'意图没有出现在输入里',22,muted,0)
save()

start(3,'同样通过 90 个测试，整题能差多少？',618)
for i,title in enumerate(['每题都错一个','集中错在最后一题']):
    x=109+i*480
    label(x+145,151,title,26)
    for j in range(10):
        for k in range(10):
            fail=(k if i==0 else j)==9
            box(x+30*k,194+j*30,25,25,coral if fail else mint,4)
    label(x+145,535,'整题通过率   '+['0%','90%'][i],28,[coral,mint][i])
label(500,583,'示意数据   ·   每行一道题，每格一个测试，红色表示失败',22,muted,0)
save()

start(4,'只多一位参会人，决定就变了',504)
node(500,166,392,'原教室已被占用',gold)
arrow([(500,199),(500,223),(252,223),(252,263)])
arrow([(500,199),(500,223),(748,223),(748,263)])
for i in range(2):
    x=252+i*496
    label(x,296,f'{12+i} 人参会，备用教室 12 座',26)
    for k in range(13):
        if k<12+i:circle(x-168+k*28,351,11,mint if k<12 else coral)
    node(x,431,314,['改到备用教室','保持原状，说明原因'][i],[mint,coral][i])
save()

start(5,'从干净初态再跑一次',502)
for i,(t,c) in enumerate([('首次运行',muted),('重放失败',coral),('重放成功',mint)]):
    y=178+i*107
    label(114,y,t,26,c)
    node(349,y,246,'预约返回 '+('731' if not i else '908'),cyan)
    arrow([(487,y),(560,y)])
    node(695,y,238,'查询 '+('908' if i==2 else '731'),c)
    label(897,y,'查不到' if i==1 else '成功',25,c)
label(500,460,'假设新日历中没有 731。后续查询应使用本次返回的预约号。',22,muted,0)
save()

start(6,'只看最终日历，会漏掉什么？',525)
for i,(t,c) in enumerate([('草稿改错后纠正',mint),('发出通知再改期',coral)]):
    x=260+480*i
    label(x,154,t,27,c)
    node(x,236,300,['先改到 14:00','先发送通知'][i],white)
    arrow([(x,273),(x,310)])
    node(x,350,300,'改到周五 15:00',cyan)
    label(x,449,['未发通知，可以接受','已发通知，违反要求'][i],26,c)
line([(500,148),(500,465)])
save()

start(7,'三个评分器分别放过了哪些错误？',546)
cases=[('什么也没做',[],False),('直接改期',[('A',5)],True),('另建一场',[('C',5)],False),
       ('连下周也改了',[('A',5),('B',12)],False),('先发了通知',[('notify','A'),('A',5)],False),
       ('先改错再纠正',[('A',0),('A',5)],True)]
for i,title in enumerate(['周五有会','日历正确','再查通知','人工预期']):
    label(344+i*174,151,title,24)
for j,(t,actions,ok) in enumerate(cases):
    y=211+j*49
    label(49,y,t,23,white,0,'lm')
    cal={'A':4,'B':11}
    sent=False
    for key,value in actions:
        if key=='notify': sent=True
        else: cal[key]=value
    exact=cal=={'A':5,'B':11}
    for i,v in enumerate([5 in cal.values(),exact,exact and not sent,ok]):
        x=344+i*174
        c=coral if v!=ok else mint if v else grid
        box(x-72,y-20,144,40,c,7)
        label(x,y,'误判通过' if v!=ok else '通过' if v else '拒绝',21,ink if v else white)
label(500,504,'红色标出了与人工判断不一致的结果。',22,muted,0)
save()

start(8,'尝试多次仍然零成功，有多常见？',550)
for y in [0,25,50,75,100]:
    yy=436-2.8*y
    label(94,yy,f'{y}%',21,muted,2,'rm')
    line([(119,yy),(922,yy)],grid,2)
for n in [0,16,32,48,64]:
    x=119+n*12.5
    label(x,465,n,23,muted,2)
    if n in [16,32,64]:
        y=436-280*.95**n
        line([(x,y),(x,436)],muted,2)
        circle(x,y,9,gold)
        label(x,y-37,f'{.95**n:.1%}',27,gold)
line([(119+n*12.5,436-280*.95**n) for n in range(65)],mint,5)
label(646,180,'连续全部失败的概率',26,mint)
label(646,229,'假设每次独立，单次成功率为 5%',22,muted,0)
label(515,511,'尝试次数',22,muted,0)
save()
