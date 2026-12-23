# Feynman Studio 1.3

ファインマン図を手で組み立てたり、理論・外線・ループ数から生成したりできる日本語・英語対応のブラウザアプリです。図の線や頂点にカーソルを合わせると、散乱振幅のどの因子に対応するかが分かります。

**[アプリを開く](https://grad31415.github.io/feynman-studio/)**　｜　[日本語](https://grad31415.github.io/feynman-studio/?lang=ja)　｜　[English](https://grad31415.github.io/feynman-studio/?lang=en)　｜　[使い方と計算規約](使い方.md)　｜　[作例100件の ZIP](https://grad31415.github.io/feynman-studio/作例100.zip)

右上の **English** ／ **日本語** で表示を切り替えられます。編集中の図・計量・操作履歴は保持され、選んだ言語はブラウザに保存されます。100件の作例とパーツはどちらの言語でも検索できます。

**[Open Feynman Studio in English](https://grad31415.github.io/feynman-studio/?lang=en)** to build Feynman diagrams, list amplitudes, inspect UV power counting and copy LaTeX or TikZ. Start with the real scalar example or browse all 100 examples. Use the language button in the header to switch between Japanese and English without resetting the editor. [Download the offline app](https://grad31415.github.io/feynman-studio/Feynman%20Studio.html) for the same controls in a single file. The separate ZIP and PDF guides are in Japanese.

![QED の光子・光子散乱。図単独の発散次数と、対称性に必要な図の和に対する制約を比較](画面例.png)

## 理論と外線から振幅を求める

1. 右上の **振幅を列挙** を開き、**φ⁴ バブル** を選びます。4点相互作用だけを使う1ループの散乱が設定されます。
2. **振幅を列挙** を押すと、$s,t,u$ の3チャネルが並びます。各図の振幅、対称因子、カットオフ $\Lambda$ への依存を見比べられます。
3. **図を開く** で編集し、もう一度 **振幅を列挙** を押すと一覧へ戻れます。式はまとめてコピーでき、図を添えた TeX 文書も保存できます。

![φの4点相互作用で生じる1ループの3図とその振幅](振幅一覧.png)

外線に番号を付け、同じ接続の図を1件として数えます。散乱用・連結図すべて・1PI のみを切り替えられます。件数が多いときは、総数と先頭500件、先頭2,000件、総数のみから選べます。[数え方と適用範囲](使い方.md#外線から振幅を列挙する) に例をまとめました。

**発散次数** では、例えば光子の真空偏極で $i\mathcal M\sim\log(\Lambda/\mu)$、Ward 恒等式で **2次低下**、$D=2\to0$ と表示します。$\mu$ は基準尺度です。各図だけで分かる低下、固定された外部運動量の効果、必要な図を足した場合の制約を分けて表示します。

## 最初の図を動かす

1. リンクを開くと、実スカラー場の $s$ チャネル散乱（作例005）が表示されます。中央の破線を選び、「切り離す」を押します。
2. オレンジ色の端点をもう一方に重ねると、内部線がつながり、振幅が戻ります。
3. 左上の「計量の符号」を切り替え、伝播関数と振幅の変化を比べます。「LaTeX」と「TikZ」から式と図をコピーできます。

前回の編集を続けるには「ファイル」→「前回の図を開く」を選びます。白紙から始めるときは「ファイル」→「新規作成」を選びます。左の「伝播関数」から線を先に置き、両端に頂点をつなげることもできます。

## 作例を選ぶ

右上の「作例」で番号や反応名を検索できます。100例の内訳はツリー79例、1ループ19例、2ループ2例です。PDF のページ番号と作例番号は対応しています。

| 作例 | 見どころ |
| --- | --- |
| 004・025 | コンプトン散乱で内部運動量の異なる2つの図を比較 |
| 053〜055 | W 対生成の光子・Z ボソン・ニュートリノ交換 |
| 072 | サンセット図の重なり合う部分発散 |
| 077 | 真空偏極と Ward 恒等式による発散次数の低下 |
| 090〜093 | 重力コンプトン散乱の交換図と接触図 |

作例集 PDF　[Mostly minus (+−−−)](output/pdf/Feynman-Studio-mostly-minus.pdf)　｜　[Mostly plus (−+++)](output/pdf/Feynman-Studio-mostly-plus.pdf)

## 保存とオフライン利用

- アプリは図の編集と計算をブラウザ内で行います。図は最後の1件がそのブラウザに自動保存されます。公開ページとローカルの HTML で図を移すには、「ファイル」→「JSON に保存」と「ファイルを開く」を使います。
- オフラインで使うときは、アプリの「使い方」→「オフライン版を保存」を選び、保存した [単体版 HTML](Feynman%20Studio.html) を Chrome または Edge で開いてください。数式フォントもこの1ファイルに含まれます。
- [作例 ZIP](作例100.zip) には各図の編集用 JSON、TikZ、両計量の振幅、ループ図の発散次数、2冊の PDF が入っています。

## 計算できる範囲

実スカラー場、湯川理論、QED、QCD、標準模型、ヒッグスポータル、4次元の平坦背景での摂動重力を収録しました。相互作用を一覧から選べます。ラグランジアンの直接入力は、微分を含まない実スカラー場の多項式に対応しています。

列挙の対象は有効な頂点から作れる連結図です。相殺する図も含み、未収録の頂点、ゴースト、反項は補いません。ループ図では被積分式を生成し、表面的な UV 発散次数と部分発散を調べます。全件そろえば形式的な総和を出力できます。積分の評価、繰り込み、総和の簡約は行いません。研究に利用する際は [計算規約と適用条件](使い方.md) を確認してください。

## ソースから動かす

このリポジトリの `index.html` を開くと分割されたソースを読み込みます。単体版の再生成と基本テストには Node.js を使います。追加パッケージのインストールは不要です。

```sh
node build.cjs
node --test tests/core.test.cjs tests/features.test.cjs tests/enumerate.test.cjs tests/ward.test.cjs tests/gravity.test.cjs
```

ブラウザ試験、TeX の組版、作例集の再生成については [ソースと検証](使い方.md#ソースと検証) を参照してください。数式表示には [KaTeX 0.16.22](vendor/katex/LICENSE) を同梱しています。
