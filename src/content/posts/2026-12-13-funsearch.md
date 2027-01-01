---
title: FunSearch 论文精读：贪心顺序能让大模型来写吗？
published: 2026-12-13
cover: /assets/posts/funsearch/fun3-original.png
coverFit: contain
coverCredit:
  title: FunSearch 图 3
  author: Romera-Paredes 等
  source: https://www.nature.com/articles/s41586-023-06924-6#Fig3
  license: CC BY 4.0
  licenseUrl: https://creativecommons.org/licenses/by/4.0/
coverInContent: false
description: 从一个加不进第 257 个点的贪心解出发，拆解 DeepMind 的程序搜索，再用 Python 核验论文公开的 512 个八维向量。
category: AI4CO
tags:
  - FunSearch
  - 大语言模型
  - 组合优化
  - 贪心
draft: false
pinned: false
---

有一道构造题，给你 $3^8=6561$ 个点，让你尽可能多地选一些，要求任意三个不同的点不共线。

随手写一个贪心，按字典序从小到大枚举，能选就选。最后选出了 $256$ 个点。

把剩下的 $6305$ 个点挨个试一遍，一个都加不进去。

Google DeepMind 在 [FunSearch 这篇论文](https://doi.org/10.1038/s41586-023-06924-6)里也用了贪心，也是能选就选，最后选出了 **512** 个点。

差了一倍。那它先选了谁？

![FunSearch Fig. 1 · 沿着下方的回路看，评测过的程序进入程序库，成为下一轮提示词里的示例。](/assets/posts/funsearch/fun1-original.png)

*[FunSearch · Fig. 1 · PDF 第 2 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=2)　沿着下方的回路看，评测过的程序进入程序库，成为下一轮提示词里的示例。*

## 先把这道构造题做一下

上面有个条件还没交代，所有运算都在模 $3$ 的意义下进行。每个点是一个长度为 $n$ 的向量，每一维只能取 $0,1,2$。我们要找一个尽可能大的集合 $S\subseteq\mathbb F_3^n$，使得其中不存在两两不同的 $x,y,z$ 满足

$$
x+y+z=\mathbf 0.
$$

这样的集合叫 **cap set**。

为什么这个式子表示三点共线？从 $x$ 出发，沿着非零方向 $d$ 走，依次经过 $x,x+d,x+2d$，再走一步就回到 $x$ 了。这三个点加起来恰好是 $\mathbf 0$。反过来，给定两个不同的点 $x,y$，取 $d=y-x$，第三个点就是

$$
x+2d=2y-x=-x-y.
$$

所以每选一对点，就能算出一个以后绝对不能选的点。写个集合把这些禁用点存下来就行。

先看二维。用 $01$ 简写 $(0,1)$。按字典序扫一遍：

| 当前点 | 操作 | 新禁用的点 |
| --- | --- | --- |
| $00$ | 选 | 无 |
| $01$ | 选 | $02$ |
| $02$ | 跳过 | |
| $10$ | 选 | $20,22$ |
| $11$ | 选 |  $12,21$（$22$ 已禁用） |
| 其余点 | 全部跳过 | |

比如选入 $10$ 时，和 $01$ 配对得到 $-(1,1)=(2,2)$，所以 $22$ 被禁用。

![FunSearch Fig. 3 · 蓝色实心点构成一个大小为 4 的 cap set。彩色线段穿过边界后从另一侧接回来。](/assets/posts/funsearch/fun3-original.png)

*[FunSearch · Fig. 3 · PDF 第 4 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=4)　蓝色实心点构成一个大小为 4 的 cap set。彩色线段穿过边界后从另一侧接回来。*

最后选出的恰好是 $\{0,1\}^2$。猜一下，换成八维，是不是也只会选出 $\{0,1\}^8$？

### 为什么字典序贪心恰好选出 256 个点？

先看二进制向量。三个 $0$ 或 $1$ 相加，想被 $3$ 整除，只能全是 $0$ 或全是 $1$。每一维都相同，三个向量就相同了。因此 $\{0,1\}^n$ 本身合法。

再看任意一个带 $2$ 的向量 $z$。复制两份，把第一份里所有的 $2$ 换成 $0$，第二份里所有的 $2$ 换成 $1$，得到 $x,y$。例如

$$
z=1022,\qquad x=1000,\qquad y=1011.
$$

在原来是 $2$ 的位置上，三个数字之和为 $0+1+2=3$。其余位置三个数字相同。所以 $x+y+z=\mathbf 0$，而且 $x,y$ 的字典序都严格小于 $z$。

按字典序归纳，扫到二进制向量时，前面选的都是二进制向量，可以放心选。扫到带 $2$ 的向量时，刚才构造的 $x,y$ 已经选过了，只能跳过。

这就解释了开头的 $2^8=256$。顺便还证明了一个更麻烦的事情，**就算允许我们在最后随便补点，也救不回这个贪心了**。想做得更好，得在前面就作出不同的选择。

## 把贪心顺序单独拿出来

下面是我按论文图 2a 写的简化版。优先级越大越先选，同分按字典序处理。

```python
from itertools import product

def third(x, y):
    return tuple((-a - b) % 3 for a, b in zip(x, y))

def solve(n, priority):
    points = product(range(3), repeat=n)
    chosen, banned = [], set()
    for x in sorted(points, key=priority, reverse=True):
        if x in banned:
            continue
        for y in chosen:
            banned.add(third(x, y))
        chosen.append(x)
    return chosen

print(len(solve(8, lambda x: 0)))  # 256
```

现在假设打比赛，队友已经把上面这段写完了，留给你的任务只有一个。

```python
def priority(x):
    return 0
```

你可以数一下 $x$ 里有几个零，比较某两个位置上的数字，也可以对不同位置赋不同的权值。每改一次，跑一遍 `solve`，看最后选出了多少个点。

![FunSearch Fig. 2 · 左边给向量排优先级，右边给箱子打分。看两栏最下方，模型分别改写 priority 和 heuristic。](/assets/posts/funsearch/fun2-original.png)

*[FunSearch · Fig. 2 · PDF 第 3 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=3)　左边给向量排优先级，右边给箱子打分。看两栏最下方，模型分别改写 priority 和 heuristic。*

这里其实有两层打分，很容易混在一起。

- `priority(x)` 给**一个点**打分，决定它排在第几位。
- `len(solve(n, priority))` 给**一段程序**打分，决定这个排序规则好不好。

比如把所有点的优先级同时乘 $100$，第一层的数值可能变得很大，第二层的分数却纹丝不动。只要顺序没变，整个贪心过程就完全相同。

FunSearch 把改函数的工作交给了语言模型。接下来最值得看的，就是模型每次动手之前能看到什么。

## 下一版程序是怎么来的？

假设手里已经有了两版函数。下面的例子是为了说明提示词的组织方式，具体分数可以直接用前面的代码算。

```python
def priority_v0(x):
    return 0

def priority_v1(x):
    return x.count(2) == 1

def priority_v2(x):
    # 接下来由模型续写
    pass
```

先在二维跑一下。第二版会优先选 $02,12,20,21$。四个点可以全部选上，最后得分仍然是 $4$。两版程序选出来的点一个都不重合，得分却完全相同。

这件事在程序越来越多之后就很重要了。到底应该保留哪些版本，下一轮又拿哪几个给模型看？

### 程序库怎么抽样？

对照论文的 Methods 和公开实现 [programs_database.py](https://github.com/google-deepmind/funsearch/blob/cc53f274237d7ab05c19df939edbc1f9616a7c19/implementation/programs_database.py)，可以把一轮搜索拆成下面几步。

1. **选一个岛。** 每个岛维护自己的程序库。一次生成用到的历史版本从同一个岛里取。
2. **按测试得分分组。** 假设测三个实例，两段程序都得到 $(4,9,18)$，就归到同一组。得到 $(4,8,19)$ 的程序即使总分一样，也会落到另一组。组内可以有多段程序。
3. **抽出旧版本。** 得分高的组更容易被抽到，同组里更短的程序更容易被选中。论文通常取两段，按分数从低到高排列，加上版本号，在末尾留下新函数的函数头。
4. **生成并实测。** 模型续写函数体，评测器把它装回固定的代码框架，在测试输入上执行。有效结果连同分数一起送回程序库。

回头看二维例子。如果只测 $n=2$，两个版本的得分签名都是 $(4)$。程序库只知道它们在这道题上拿了一样的分，无法从这个签名看出两个解完全不同。**用哪些实例做评测，也会影响搜索能区分哪些程序。**

各个岛也会定期交流。按岛内最高分排名，较弱的一半会被重置，再从保留下来的岛中抽取优秀程序作为起点。这样就算某个岛长期困在一种写法上，也有机会换个起点。

论文使用的是 Codey，实验中没有针对这两道题微调模型。一直在更新的是程序库，下一次生成时，模型看到的示例也随之改变。

## 512 个点到底长什么样？

![FunSearch Fig. 4 · 先看 a 中八维那一列，再对照 b 的优先级函数和 c 的显式构造。下面的镜像规律就藏在 b 的下标里。](/assets/posts/funsearch/fun4-original.png)

*[FunSearch · Fig. 4 · PDF 第 5 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=5)　先看 a 中八维那一列，再对照 b 的优先级函数和 c 的显式构造。下面的镜像规律就藏在 b 的下标里。*

论文图 4b 里的函数有几行很有意思。它会检查一个向量里有没有零，还会比较下面三对位置（下标从 $0$ 开始）：

$$
(x_1,x_7),\quad(x_2,x_6),\quad(x_3,x_5).
$$

把八个坐标按下标排成一圈，沿着穿过 $0$ 和 $4$ 的轴对折，恰好就是这三对位置重合。记三对中相等的对数为 $r$，非零坐标数为 $w$。

我把[作者公开的 512 个向量](https://github.com/google-deepmind/funsearch/blob/cc53f274237d7ab05c19df939edbc1f9616a7c19/cap_set/n8_size512.txt)按这两个量重新数了一遍。

| 非零坐标数 $w$ | $r=0$ | $r=1$ | $r=2$ | $r=3$ | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 4 | 128 | 128 | 0 | 0 | 256 |
| 5 | 32 | 96 | 0 | 0 | 128 |
| 8 | 0 | 0 | 96 | 32 | 128 |
| 合计 | 160 | 224 | 96 | 32 | 512 |

$w=8$ 这一行可以直接手算。

八个位置都只能填 $1$ 或 $2$。位置 $0,4$ 随便填，有 $2^2$ 种。其余三对位置，先决定哪几对相等，再给每一对的第一个位置选一个数，第二个位置就确定了。所以恰好有 $k$ 对相等的向量共有

$$
2^2\binom{3}{k}2^3=32\binom{3}{k}
$$

个。代入 $k=2,3$，正好是 $96$ 和 $32$。

也就是说，**所有不含零且至少有两对镜像位置相等的向量，全部出现在这个解里。** 对于另外两行，只知道 $w,r$ 还不能确定哪些点被选中，还要看零出现的位置等条件。作者把从程序中整理出的显式构造放在了 [Notebook 的 `build_512_cap`](https://github.com/google-deepmind/funsearch/blob/cc53f274237d7ab05c19df939edbc1f9616a7c19/cap_set/cap_set.ipynb) 里。

### 自己验一遍

下载前面的 `n8_size512.txt`，放在当前目录。这里单独写一个验证器，不依赖生成这组点的程序。枚举 $512$ 个点中的任意一对，算出第三点，检查它是否也在集合里。

```python
import json
from collections import Counter
from itertools import combinations

with open("n8_size512.txt", encoding="utf-8") as f:
    rows = [tuple(json.loads(line)) for line in f if line.strip()]

S = set(rows)
assert len(rows) == len(S) == 512
assert all(len(x) == 8 and set(x) <= {0, 1, 2} for x in S)

stats = Counter((8 - x.count(0), sum(x[i] == x[-i] for i in (1, 2, 3)))
                for x in S)
print(sorted(stats.items()))

blocked = set()
for x, y in combinations(S, 2):
    z = tuple((-a - b) % 3 for a, b in zip(x, y))
    assert z not in S, (x, y, z)
    blocked.add(z)

print(len(S), len(blocked), 3**8 - len(S) - len(blocked))
# 512 6049 0
```

最后那个 $0$ 很有意思。枚举 $\binom{512}{2}=130816$ 对点，去重后恰好禁用了剩下的 $6049$ 个点。

开头的 $256$ 个点也有这个性质。两个解都是**极大**的，大小却差了一倍。我们证明了八维的最大值至少是 $512$，至于能不能选出 $513$ 个点，这段代码回答不了。

还要注意找到它的难度。论文 Methods 报告，在八维直接构造的 140 次独立实验中，只有 4 次找到了大小为 512 的解。这里的一次实验包含多轮生成和评测。本文核验的是公开结果，没有重跑完整的演化搜索。

### 另一条路线里也藏着对称性

前面固定了八维，关心的是能选多少个点。论文还研究了维度不断增大时，集合规模能增长得多快。作者借助一种辅助集合（admissible set）改进了增长率的下界。这次从代码里读出的规律也变了。

![FunSearch Fig. 5 · 看 b 中反复一起出现的下标。0、4、8 是一组，1、5、9 又是一组。这里的颜色标记来自原论文。](/assets/posts/funsearch/fun5-original.png)

*[FunSearch · Fig. 5 · PDF 第 6 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=6)　看 b 中反复一起出现的下标。0、4、8 是一组，1、5、9 又是一组。这里的颜色标记来自原论文。*

把下标按除以 4 的余数分组，12 个坐标正好分成四组三元组。作者进一步验证了每组内部可以独立循环置换，得到的集合保持不变。图 4 里看的是对折，图 5 里看的是轮换。两次都是先从程序里发现线索，再去检查构造本身。

## 换一道更像算法竞赛的题

在线一维装箱。每个箱子容量为 $10$，物品依次到达，每次都要立刻决定装在哪个箱子里，放好以后不能挪动。目标是尽量少用箱子。

考虑下面这组输入：

$$
6,\ 7,\ 2,\ 3,\ 2.
$$

前两个物品放完，两个箱子分别剩下 $4,3$ 的空间。现在来了一个 $2$，放哪儿？

Best Fit 会挑能放下它的最紧的箱子，也就是剩 $3$ 的那个。我们把两种决策都走一遍，后面的物品统一按 Best Fit 放。表格里记录的是各箱**剩余容量**。

| 到达的物品 | 第三个物品放进剩 3 的箱子 | 第三个物品放进剩 4 的箱子 |
| --- | --- | --- |
| 前两个放完 | $(4,3)$ | $(4,3)$ |
| $2$ | $(4,1)$ | $(2,3)$ |
| $3$ | $(1,1)$ | $(2,0)$ |
| $2$ | $(1,1,8)$ | $(0,0)$ |

左边两份大小为 $1$ 的空隙加起来明明够用，可惜物品不能拆。右边刚好装满两个箱子。

那就优先放进剩 $4$ 的箱子？把后两个物品换成 $4,1$ 试一下。左边的 $(4,1)$ 刚好接住，右边的 $(2,3)$ 却连下一个 $4$ 都放不下。

两道题的前三个物品完全相同，在线算法做决定时看不到后缀。**哪种选择平均更好，和接下来更可能出现什么样的物品有关。**

论文图 2b 把这里的接口改成了 `heuristic(item, bins)`。输入是当前物品大小和各个可行箱子的剩余空间，输出是每个箱子的分数。给剩余空间取负数，就能实现 Best Fit。FunSearch 从这个规则出发，搜索新的评分函数。

作者观察到一些搜出来的函数有个共同点。能塞得非常紧时，它们愿意选最紧的箱子。否则，它们有时会选择放完后还能留下较大空间的箱子。上面的例子是我构造的，用来说明这种取舍，具体程序在这组输入上会怎么选还得看它的打分。

![FunSearch Fig. 6 · 注意倒数第二行的四次方惩罚。放入物品后剩下的空间越大，对最紧箱子的扣分就越重。](/assets/posts/funsearch/fun6-original.png)

*[FunSearch · Fig. 6 · PDF 第 7 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=7)　注意倒数第二行的四次方惩罚。放入物品后剩下的空间越大，对最紧箱子的扣分就越重。*

### 论文里的 0.03% 是什么意思？

下面摘录[原文表 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC10794145/#Tab1)中的几列。数值衡量使用的箱数相对离线最优值的 $L_2$ 下界多出多少，越小越好。

![FunSearch Table 1 · 原表列出了七组测试结果。下面保留四列，方便对照 OR4 和 Weibull 100k。](/assets/posts/funsearch/funT-original.png)

*[FunSearch · Table 1 · PDF 第 6 页](https://www.nature.com/articles/s41586-023-06924-6.pdf#page=6)　原表列出了七组测试结果。下面保留四列，方便对照 OR4 和 Weibull 100k。*

| 方法 | OR1 | OR4 | Weibull 5k | Weibull 100k |
| --- | ---: | ---: | ---: | ---: |
| First Fit | 6.42% | 5.23% | 4.23% | 4.00% |
| Best Fit | 5.81% | 4.94% | 3.98% | 3.79% |
| FunSearch | 5.30% | 2.47% | 0.68% | 0.03% |

看 OR4 这一列，$4.94\%$ 降到了 $2.47\%$，刚好减半。减半的是**超出下界的部分**。举个便于计算的例子，假如下界为 $10000$ 个箱子，对应的用量就是 $10494$ 和 $10247$，实际少用了 $247$ 个。

OR 这组实验用与 OR1 规模相同的生成实例做演化，再到 OR1 至 OR4 上测试。Weibull 这组另外在相应分布上做演化。表中最后的 $0.03\%$ 对应 Weibull 的十万物品实例。前面只换两个物品就能让决策优劣反过来，读这个数字时也得把分布和规模一起带上。

## 如果拿它来做图算法

读完这篇论文，我最想试的接口是最大团搜索里的分支顺序。

假设当前团为 $Q$，候选集为 $C$，从 $C$ 里挑一个点 $v$，分别搜选它和不选它的分支。先搜哪个点，有可能影响我们多早找到一个足够大的团，进而影响后面有多少分支能被上界剪掉。

可以把候选点在 $G[C]$ 中的度、邻居之间的边数等信息交给评分函数，让它决定先试哪个点。两个分支照常保留，剪枝仍然使用已经证明正确的上界。这样即使模型给出了一个很差的顺序，只要每次都从候选集里合法地选点并完成搜索，答案仍然正确。

评测时我会同时记录搜索节点数和总耗时。假如为了给每个点打分，要先把它的邻居两两枚举一遍，那即使搜索树小了一半，程序也可能更慢。

这跟前面两道题的区别挺有意思。构造 cap set 时，选错一个点，最后可能少选几百个点。精确搜索最大团时，选错一个分支顺序，最后可能多跑几个小时。两者都能留出一个 `priority` 函数，但给这段程序打分时，得先想清楚自己究竟想优化什么。

---

**论文**　Romera-Paredes 等，[Mathematical discoveries from program search with large language models](https://doi.org/10.1038/s41586-023-06924-6)，*Nature* **625**, 468–475 (2024)，2023 年 12 月 14 日在线发表。[开放全文](https://pmc.ncbi.nlm.nih.gov/articles/PMC10794145/) · [Google DeepMind 官方解读](https://deepmind.google/blog/funsearch-making-new-discoveries-in-mathematical-sciences-using-large-language-models/)

**代码与数据**　[Google DeepMind / funsearch](https://github.com/google-deepmind/funsearch/tree/cc53f274237d7ab05c19df939edbc1f9616a7c19) 提供了构造、装箱评测和单线程搜索框架。生成模型、执行不可信程序的沙箱和分布式基础设施未随仓库提供。文中的两个手算例子、简化贪心和数据核验代码可以独立使用。

**图表来源**　图 1–6 和表 1 均取自 [Romera-Paredes 等的 Nature 原文](https://doi.org/10.1038/s41586-023-06924-6)，© The Author(s) 2023，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。从 PDF 裁取图表区域，保留原图内容和编号，图下中文说明为本文所写。
