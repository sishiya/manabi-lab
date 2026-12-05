# 電脳の街を歩く（仮） 開発メモ

## 別セッションで続けるとき（まずここ）
- **状態**: 段階A1（見た目と歩く・パソコン）が動く（2026-12-05）。**公開する街のデータはまだない**（`data/places.json` は空）。手元の試す駅だけで動く。保管庫にも載せていない。
- **次にやること**: ユーザーに光らせ方の3案から選んでもらう → 段階A2（スマホ・電池）。公開版の駅を決める（決めること1）。
- **読む順**: `PLAN.md` → この DEVNOTES の「A1 のしくみ」 → `js/main.js`（読みこみ・さわる・描く）→ 必要なら `js/city.js`（見た目）・`js/walk.js`（歩く）。
- **試す駅は公開しない**: 駅の名前・位置・市の PLATEAU の URL・ジオイド高は `cyber-walk/local-start.json`（.gitignore）にだけ書く。コード・文書・コミットメッセージに駅や市の名前を書かない（RULES 7章「身近な場所」）。取ってきたデータ `tools/out/` も Git に入れない。
- **ユーザーの好み**: ルックは B-5「光る箱の街」（暗い紺・青く光る箱）。ストリートビューのように目の高さで歩く。

## ファイル構成
| ファイル | 中身 | 主な関数 |
|---|---|---|
| `PLAN.md` | 企画書 | |
| `index.html`・`css/style.css` | 画面（全面の 3D・下にカード1つ・切りかえ2つ・出典。説明は `<dialog>`） | |
| `js/main.js` | 街のデータを読む（`?p=`）・描く（変わったときだけ）・さわる（建物→地面→駅の箱の順）・カードの文・出典・`Power` | `loadPack` `pick` `showBuilding` `setLook` `frame` |
| `js/city.js` | 見た目: 壁の四角に壁の上の m（s,t）を持たせ、輪郭までの画素の距離で光らせるシェーダー・地面の格子・道の帯・水・駅の名前。光らせ方の3案 `LOOKS` | `buildCity` `applyLook` `label` |
| `js/walk.js` | 歩く: 目 1.6 m・行き先へ・キー・壁の線と円のぶつかり（16 m の格子、0.2 m ずつ） | `Walls` `Walker` |
| `data/places.json` | 公開する街の一覧（いまは空）。街は `data/<id>.json` | |
| `data-local/local.json` | **Git に入れない**。試す駅の街（`tools/a1-pack.mjs` が作る） | |
| `local-start.json` | **Git に入れない**。試す駅 `{name, lon, lat, half, plateauLod1, geoid}` | |
| `tools/lib-geo.mjs` | A0 の道具の共通部品: WGS84・ECEF・ENU、取ったものを `out/cache` に残す、MVT（`god-view/js/mvt.js` を vm で読む）、b3dm・glb の読み、Draco を解く | `makeENU` `lonlat2enu` `cachedFetch` `decodeMVT` `parseB3dm` `decodeDracoPrimitive` |
| `tools/a0-probe.mjs` | 下調べ: 駅の位置（OSM の poi）と PLATEAU のタイル1枚の中身 | |
| `tools/a0-build.mjs` | ±half m の PLATEAU LOD1 と OSM を同じ座標にそろえ、ずれ・地面・高架を測って `out/a0.json` に | |
| `tools/a0-view.html` | 上から見る図（手元だけ。`out/a0.json` を読む）。ホイールで拡大、ドラッグで移動。`__a0.zoom(倍率, 東, 北)` | |
| `tools/a1-pack.mjs` | `out/a0.json` → 画面が読む街の JSON（屋根の三角形 → まわりの輪、まっすぐな点を間引く・最初に立つ場所を決める）。試す駅は `data-local/`、それ以外は `data/<id>.json` | `roofToRings` |
| `tools/package.json` | 道具だけが使う `draco3d`（Google、Apache-2.0）。`cd cyber-walk/tools; npm install` | |

## 動かし方（A0 の道具）
```
cd cyber-walk/tools; npm install; cd ../..
node cyber-walk/tools/a0-build.mjs      # 2回目からは out/cache を使う
node cyber-walk/tools/a1-pack.mjs       # → data-local/local.json（画面が読む街）
```
画面は http://localhost:8765/cyber-walk/ （手元の `data-local/local.json` があればそれ、なければ `data/places.json` の最初の街）。
図は http://localhost:8765/cyber-walk/tools/a0-view.html （`.claude/launch.json` の `apps`）。

## A0 の結果（2026-12-05、試す駅のまわり ±600 m）
- **PLATEAU LOD1 の形式**: 3D Tiles 1.0 の **b3dm**。glb は `CESIUM_RTC`（中心の座標）と **`KHR_draco_mesh_compression`**（Draco 圧縮）。glTF は y が上 → ECEF へは (x, −z, y)＋RTC の中心。
- **属性の名前**（まとめの表 batch table に配列で入っている）: `bldg:measuredHeight`（測った高さ）、`uro:lod1HeightType`（高さの決め方）、`uro:BuildingDetailAttribute_uro:surveyYear`（調べた年）、`uro:geometrySrcDescLod1`（形の出どころ）、`bldg:usage`（用途）、`gml:name`（名前。駅などだけ）。浸水想定の属性もある。
- **高さの決め方の内訳**: ほとんど（約 98%）が「点群から取得_中央値」。ほかに「航空写真図化_最高高さ」と「取得不可のため一律値（3m）」が少し（約 1% ずつ）。→ 段階A1 の「さわると測り方」がそのまま出せる。「一律 3 m」は正直に出す。
- **ずれ**: OSM の建物と PLATEAU の箱を重心で百数十組くらべて、中央値のずれは東西・南北とも 0.2 m 以内。重心の差は中央値 1.6 m・90% が 6 m 以内（形のちがいによる）。**位置合わせは直さなくてよい**（経緯度に戻してから ENU にしているので、MVT に緯度の cos をかける必要なし）。
- **地面の高さ**: 箱の底（楕円体高）の中央値を地面にする。10〜90% の幅は ±0.3 m。国土地理院の標高（5m メッシュ・レーザ）＋ジオイド高との差は 0.7 m（このあたりは平ら）。絶対値は手元の `tools/out/a0.json` だけに置く（場所が絞れるため）。
- **OSM の建物は少ない**: 同じ範囲で PLATEAU の 1 割未満。PLATEAU がないと街にならない。
- **高架**: OSM の線路には橋（`brunnel=bridge`）の印と layer はあるが、高さはない。
- **駅は箱**: PLATEAU では駅そのものが「運輸倉庫施設」の名前入りの大きな箱。LOD1 は地面から押し出した形なので、**高架の下の通り抜けは箱にふさがれる**。
- **大きさ**: PLATEAU の 1 タイル（約 600 m 四方）が約 **5.4 MB**、そのうち 74% は属性の JSON（ほかは形 1.3 MB）。サーバーは圧縮しない。±600 m で 9 タイル・**49 MB**。CORS は `*`、Cache-Control 1 時間。OpenFreeMap の z14 は 9 枚で 0.8 MB。必要なものだけ取り出すと 1.2 MB（JSON・圧縮なし）。

## A0 のあと決めたこと（2026-12-05 ユーザー「おすすめどおり進めて」）
1. **データの持ち方**: 前もって手元で小さくした自前の JSON（`tools/a1-pack.mjs`）。3DTilesRendererJS・Draco は画面では使わない。公開版は有名な駅の街だけ `data/` に置き、試す駅は `data-local/`（Git に入れない）。街の JSON は 1 km 四方で 1 MB 弱（gzip で 2 割ほど）。
2. **駅の箱**: 名前が「〜駅」の箱（`pass:1`）だけ通りぬけられる。いつも「すける箱」の見た目にし、さわると「データでは駅全体が1つの箱。この画面では通りぬけられるようにしています」。
3. **高架**: 高さをでっち上げない。地面に黄色の帯で引き、説明に「データに高さがないので地面に引いています」。

## A1 のしくみ
- **座標**: three の x = 東、y = 上、z = −北。向き yaw は 0 = 北・左回りが正（`Walker`）。地面は y = 0（箱の底の中央値）。箱の高さは「上の面 − 地面」、カードに出す高さは PLATEAU の `measuredHeight`（`h`）。
- **光る輪郭**: 線は使わない。壁の四角ごとに (s, t) = 壁の上の m を持たせ、`fwidth` で「ふちまで何画素か」を出して光らせる（太さは画素で一定、建物の数に重さがよらない）。屋根のふちは壁の上のふちが描く。近くの壁には 2 m（とても近いと 1 m）のうすい目盛り（ものさし。階の線ではない。壁にぶつかったとき真っ暗にならないため）。
- **見た目の案**（`LOOKS`）: 2026-12-05 ユーザー「イメージ違う、マトリックス風に（丸コピにならない範囲で）」→「データの雨は見やすいが、透けないと電脳世界に見えない（物があるように見える）。箱のワイヤフレームも違う。面や線を直接描かず、ごちゃつかせず、壁があると伝わる表現を」。いまの4案: **w 文字の滝**（壁は数字の雨だけ・足もとにたまる光）／**s スキャン**（自分から光の輪が 28 m/s で広がり、当たった壁と地面が一瞬浮かんで消える）／**n 近くだけ**（まわり 10〜32 m の壁だけ数字）／m データの雨（不透明な箱。見くらべ用）。w・s・n は `mode` 1〜3: 屋根は描かず、外向きの面だけ（`FrontSide`。裏から重ならない）、足し算で重ねる。色の組は `PALS`（blue・green。いまは green だけ使う）。青い輪郭・すける雨・すける箱・細い線はやめた。
- **数字の雨（丸写しにしない工夫）**: 映画の文字（左右反転のカタカナ）は使わず、**その建物の測った高さと調べた年**（例「12.3m/2023/」）を `0-9 . m /` の自前の文字の絵（canvas）で壁に流す。外から見て読める向きにするため、輪が右回りなら壁の向きを入れかえる。列ごとに速さがちがい、頭の文字だけ白っぽい。150 m より遠くでは消す。**雨・スキャンの見た目では止まっていても 1 秒 30 コマで描きつづける**（電池。画面を離れたら `Power` で止まる）。
- **操作**: ドラッグの左右・上下の反転を「操作」の画面で別々に選べる（`localStorage` の `cyber-walk-opt`）。Shift を押しているあいだダッシュ（早歩きの 3 倍、`DASH`）。（2026-12-05 ユーザーの依頼）
- **さわる**: ふつうの建物 → 地面（歩く）→ 駅の箱 の順で決める（駅の箱は通りぬけられるので、地面に当たるクリックは歩くほう）。ドラッグと区別するのは 6 px。
- **最初に立つ場所**（`a1-pack.mjs`）: 駅の箱の重心から 48 方向に出て、箱の外 14 m の点のうち、まわりが開けている・箱と駅の点に近い所。駅の重心の方を向く。
- **描く**: 変わったとき（歩く・見まわす・切りかえ・行き先の印）だけ。止まると requestAnimationFrame も止める。`Power` で離れたら止まる。パソコンで1コマ約 3 ms（ブルームなし 0.4 ms、1024×768・画素比 1.25）。
- **出典**: PLATEAU は市の著作物（G空間情報センター・CC BY 4.0 互換）。「3D都市モデル（Project PLATEAU）〈市〉（2023年度）を加工して作成」＋国や市が作ったものではない、と説明に。市の名前は街のデータ（`meta.plateau.city`）から出す（コードに書かない）。OpenFreeMap は「OpenFreeMap © OpenMapTiles Data from OpenStreetMap」とリンク（利用条件 2026-12-05 読んだ）。OpenFreeMap からまとめて取るときは 1 回 3,000 タイル・50 MB・同時 4 本まで、User-Agent を付ける（`lib-geo.mjs` の `UA`）。

## 確認のしかた（変更のたびに）
- A0 の道具: `node cyber-walk/tools/a0-build.mjs` が最後に `wrote …a0.json` を出す。`a0-view.html` で、オレンジ（OSM）の輪郭が青い箱の上に重なる。
- 街のデータ: `node cyber-walk/tools/a1-pack.mjs` が `建物 … 通りぬけ …`・`最初に立つ場所 …`・`wrote …` を出す。
- 画面（http://localhost:8765/cyber-walk/）: ①駅の名前が浮かび、カードに「〈駅〉の前に立っています」 ②地面をクリック → 黄色い輪が出てそこまで歩く ③W で建物へ進む → 壁の手前で止まり「建物にぶつかって止まりました」 ④建物をクリック → 黄色く光り、カードに高さと測り方 ⑤駅の箱をクリック（空のほう）→「データでは駅全体が1つの箱…」 ⑥光らせ方3案・速さの切りかえ ⑦「このアプリについて」が開いて閉じる ⑧幅 375・393px でカードとボタンが重ならない ⑨コンソールにエラーなし。
