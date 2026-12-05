# 電脳の街を歩く（仮） 開発メモ

## 別セッションで続けるとき（まずここ）
- **状態**: 段階A0（データと位置合わせ）が済んだ（2026-12-05）。画面のアプリはまだない（index.html なし。保管庫にも載せていない）。
- **次にやること**: 段階A1（見た目と歩く・パソコン）。その前に、下の「A0 で決めたこと・ユーザーに確かめること」をユーザーと決める。
- **読む順**: `PLAN.md` → この DEVNOTES の「A0 の結果」 → `tools/a0-build.mjs`。
- **試す駅は公開しない**: 駅の名前・位置・市の PLATEAU の URL・ジオイド高は `cyber-walk/local-start.json`（.gitignore）にだけ書く。コード・文書・コミットメッセージに駅や市の名前を書かない（RULES 7章「身近な場所」）。取ってきたデータ `tools/out/` も Git に入れない。
- **ユーザーの好み**: ルックは B-5「光る箱の街」（暗い紺・青く光る箱）。ストリートビューのように目の高さで歩く。

## ファイル構成
| ファイル | 中身 | 主な関数 |
|---|---|---|
| `PLAN.md` | 企画書 | |
| `local-start.json` | **Git に入れない**。試す駅 `{name, lon, lat, half, plateauLod1, geoid}` | |
| `tools/lib-geo.mjs` | A0 の道具の共通部品: WGS84・ECEF・ENU、取ったものを `out/cache` に残す、MVT（`god-view/js/mvt.js` を vm で読む）、b3dm・glb の読み、Draco を解く | `makeENU` `lonlat2enu` `cachedFetch` `decodeMVT` `parseB3dm` `decodeDracoPrimitive` |
| `tools/a0-probe.mjs` | 下調べ: 駅の位置（OSM の poi）と PLATEAU のタイル1枚の中身 | |
| `tools/a0-build.mjs` | ±half m の PLATEAU LOD1 と OSM を同じ座標にそろえ、ずれ・地面・高架を測って `out/a0.json` に | |
| `tools/a0-view.html` | 上から見る図（手元だけ。`out/a0.json` を読む）。ホイールで拡大、ドラッグで移動。`__a0.zoom(倍率, 東, 北)` | |
| `tools/package.json` | 道具だけが使う `draco3d`（Google、Apache-2.0）。`cd cyber-walk/tools; npm install` | |

## 動かし方（A0 の道具）
```
cd cyber-walk/tools; npm install; cd ../..
node cyber-walk/tools/a0-build.mjs      # 2回目からは out/cache を使う
```
図は http://localhost:8765/cyber-walk/tools/a0-view.html （`.claude/launch.json` の `apps`）。

## A0 の結果（2026-12-05、試す駅のまわり ±600 m）
- **PLATEAU LOD1 の形式**: 3D Tiles 1.0 の **b3dm**。glb は `CESIUM_RTC`（中心の座標）と **`KHR_draco_mesh_compression`**（Draco 圧縮）。glTF は y が上 → ECEF へは (x, −z, y)＋RTC の中心。
- **属性の名前**（まとめの表 batch table に配列で入っている）: `bldg:measuredHeight`（測った高さ）、`uro:lod1HeightType`（高さの決め方）、`uro:BuildingDetailAttribute_uro:surveyYear`（調べた年）、`uro:geometrySrcDescLod1`（形の出どころ）、`bldg:usage`（用途）、`gml:name`（名前。駅などだけ）。浸水想定の属性もある。
- **高さの決め方の内訳**: ほとんど（約 98%）が「点群から取得_中央値」。ほかに「航空写真図化_最高高さ」と「取得不可のため一律値（3m）」が少し（約 1% ずつ）。→ 段階A1 の「さわると測り方」がそのまま出せる。「一律 3 m」は正直に出す。
- **ずれ**: OSM の建物と PLATEAU の箱を重心で百数十組くらべて、中央値のずれは東西・南北とも 0.2 m 以内。重心の差は中央値 1.6 m・90% が 6 m 以内（形のちがいによる）。**位置合わせは直さなくてよい**（経緯度に戻してから ENU にしているので、MVT に緯度の cos をかける必要なし）。
- **地面の高さ**: 箱の底（楕円体高）の中央値を地面にする。10〜90% の幅は ±0.3 m。国土地理院の標高（5m メッシュ・レーザ）＋ジオイド高との差は 0.7 m（このあたりは平ら）。絶対値は手元の `tools/out/a0.json` だけに置く（場所が絞れるため）。
- **OSM の建物は少ない**: 同じ範囲で PLATEAU の 1 割未満。PLATEAU がないと街にならない。
- **高架**: OSM の線路の橋（`brunnel=bridge`）が 30 本（layer 1 が 22・layer 2 が 8）。OSM に高さはない。
- **駅は箱**: PLATEAU では駅そのものが「運輸倉庫施設」の名前入りの大きな箱。LOD1 は地面から押し出した形なので、**高架の下の通り抜けは箱にふさがれる**。
- **大きさ**: PLATEAU の 1 タイル（約 600 m 四方）が約 **5.4 MB**、そのうち 74% は属性の JSON（ほかは形 1.3 MB）。サーバーは圧縮しない。±600 m で 9 タイル・**49 MB**。CORS は `*`、Cache-Control 1 時間。OpenFreeMap の z14 は 9 枚で 0.8 MB。必要なものだけ取り出すと 1.2 MB（JSON・圧縮なし）。

## A0 で決めたこと・ユーザーに確かめること
1. **データの持ち方（提案）**: PLATEAU をその場で読むと、スマホで 1 km 四方に約 50 MB かかる。**前もって手元で小さくした自前のタイル**（屋根の形・底と上の高さ・高さの決め方・調べた年・用途・名前だけ）にして Pages に置く。→ 3DTilesRendererJS・Draco は画面では要らなくなる（PLAN の選んだものを変える）。ただし Pages に置くと、置いた場所の街がわかる → 公開版は有名な駅をいくつか（決めること1）、試す駅のタイルは手元だけ。
2. **駅の箱**: そのまま箱にする（データのとおり）か、駅の箱だけ通り抜けられるようにする（「データでは箱」と画面で正直に）か。
3. **高架の線路**: OSM に高さがないので、駅の箱の高さなどからの推定で持ち上げて「推定」と書くか、地面に引いて色で「高架」と示すか。

## 確認のしかた（変更のたびに）
- A0 の道具: `node cyber-walk/tools/a0-build.mjs` が最後に `wrote …a0.json` を出す。`a0-view.html` で、オレンジ（OSM）の輪郭が青い箱の上に重なる。
