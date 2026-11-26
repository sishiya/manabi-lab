// CDの虹色のしくみ — 円盤を描くシェーダー（WebGL2）。式は js/optics.js と同じ（そちらが verify で確かめてある）。
'use strict';
window.Shaders = {
vs: `#version 300 es
in vec2 aP; out vec2 vUV;
void main(){ vUV = aP; gl_Position = vec4(aP, 0., 1.); }`,

fs: `#version 300 es
precision highp float;
precision highp int;
in vec2 vUV; out vec4 o;
uniform vec3 uEye, uFwd, uRight, uUp;   // カメラ（mm）
uniform float uTanH, uAspect;
uniform int uLinear;                     // 1: 拡大中（面の点を中心＋ヤコビ行列で出す）
uniform vec3 uPc; uniform vec2 uJx, uJy; // 画面の uv → 面の点（mm）
uniform vec3 uLight; uniform float uSrcR, uSrcL; uniform vec3 uSrcXYZ; // 光源の位置（mm）・見かけの半径（rad）・明るさ・色
uniform float uD, uW, uH, uN, uT;        // 円盤（µm）
uniform sampler2D uCum; uniform int uNN; uniform float uNM0; // 波長の累積の表（行 0..3: 次数 |m|、行 4: もや）
uniform sampler2D uPsd; uniform float uPsdMax;               // トラックに沿ったゆらぎのスペクトル
uniform float uHazeNm[16]; uniform vec3 uHazeW[16];
uniform float uExpo, uEnv;
// 拡大した模式図
uniform float uMicro; uniform vec2 uMg, uMt; uniform float uFracG, uFracT; uniform float uTrackBase; uniform sampler2D uPits; uniform float uPitsW;
uniform float uPxUm; // 1 px あたり何 µm

const float PI = 3.14159265;
const vec3 W65 = vec3(0.9505, 1.0, 1.089); // 部屋のうす明かり（白）
vec3 cumAt(int row, float nm){
  float x = clamp(nm - uNM0, 0., float(uNN - 1) - 0.001); int i = int(floor(x)); float f = x - float(i);
  vec3 a = texelFetch(uCum, ivec2(i, row), 0).rgb, b = texelFetch(uCum, ivec2(i + 1, row), 0).rgb;
  return mix(a, b, f);
}
float fres(float c){ float r0 = 0.0465; return r0 + (1. - r0) * pow(1. - clamp(c, 0., 1.), 5.); } // n=1.55（Schlick）
float sincf(float x){ return abs(x) < 1e-4 ? 1. : sin(PI * x) / (PI * x); }
float psdAt(float f){ f = abs(f); if (f >= uPsdMax) return 0.; return texture(uPsd, vec2(f / uPsdMax, 0.5)).r; }

// 光が来る向き（ここから光源を見た向きの面に沿った成分）の楕円に、次数 m の波長の線が入る区間 [λ1, λ2]
// e(s) = D − s·g が楕円（軸 A: 光の向き、B: それに直角）の中: α s² + β s + γ ≤ 0
bool band(vec2 D, vec2 g, vec2 ah, float A, float B, out float s1, out float s2){
  vec2 ap = vec2(-ah.y, ah.x);
  float qa = dot(g, ah), qb = dot(g, ap), pa = dot(D, ah), pb = dot(D, ap);
  float al = qa*qa/(A*A) + qb*qb/(B*B), be = -2.*(pa*qa/(A*A) + pb*qb/(B*B)), ga = pa*pa/(A*A) + pb*pb/(B*B) - 1.;
  float disc = be*be - 4.*al*ga; if (disc <= 0.) return false;
  float sq = sqrt(disc); s1 = (-be - sq) / (2.*al); s2 = (-be + sq) / (2.*al); return true;
}

vec3 tone(vec3 xyz){
  vec3 c = mat3(3.2406,-0.9689,0.0557, -1.5372,1.8758,-0.2040, -0.4986,0.0415,1.0570) * xyz;
  float y = max(xyz.y, 0.); float mn = min(c.r, min(c.g, c.b));
  if (mn < 0.) c += -mn;                        // sRGB の外の色は、白を足して範囲に入れる
  c *= uExpo;
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); // ACES の近似
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}

void main(){
  vec2 uv = vUV;
  vec3 P, dir;
  if (uLinear == 1){ P = uPc + vec3(uJx * uv.x + uJy * uv.y, 0.); dir = normalize(P - uEye); }
  else {
    dir = normalize(uFwd + uv.x * uTanH * uAspect * uRight + uv.y * uTanH * uUp);
    // 電球そのもの
    vec3 oc = uEye - uLight; float rad = length(uLight - uEye) * uSrcR;
    float bb = dot(oc, dir), cc = dot(oc, oc) - rad * rad, h = bb * bb - cc;
    if (h > 0. && -bb > 0. && uLight.z < 1e5){ o = vec4(tone(uSrcXYZ * uSrcL), 1.); return; }
    if (dir.z >= -1e-6){ o = vec4(tone(W65 * uEnv * 0.6), 1.); return; }
    P = uEye + dir * (-uEye.z / dir.z);
  }
  float r = length(P.xy);
  vec3 L2P = P - uLight; vec3 uin = normalize(L2P); vec3 v = -dir;
  vec2 a = uin.xy, b = v.xy, D = b - a;
  float ci = abs(uin.z), co = abs(v.z);
  vec3 xyz = vec3(0.);
  vec2 ah = length(a) > 1e-6 ? normalize(a) : vec2(1., 0.);
  float A = uSrcR * ci, B = uSrcR;           // 光源の円が、面に沿った向きの空間でつくる楕円
  bool inMirror = (dot(D, ah) * dot(D, ah)) / (A * A) + (dot(D, vec2(-ah.y, ah.x)) * dot(D, vec2(-ah.y, ah.x))) / (B * B) <= 1.;

  float plate = (r > 7.5 && r < 60.) ? 1. : 0.;   // 透明な板（穴 半径 7.5 mm、外 60 mm）
  float metal = (r > 21. && r < 58.5) ? 1. : 0.;  // アルミの膜
  float data = (r > 23. && r < 58.) ? 1. : 0.;    // 溝のある所
  float Tin = 1. - fres(ci), Tout = 1. - fres(co);

  if (plate < 0.5 || metal < 0.5){
    // 机（暗い布。光源からの照り返しはごく小さい）＋透明な板の表面の映り込み
    float lam = 0.08 * (ci) * uSrcR * uSrcR * uSrcL * 3.;
    xyz = uSrcXYZ * lam + W65 * uEnv * 0.08;
    if (plate > 0.5){ xyz *= Tin * Tout; if (inMirror) xyz += uSrcXYZ * uSrcL * fres(co); xyz += W65 * uEnv * fres(co); }
  } else {
    // 上の面のふつうの反射（白）
    if (inMirror) xyz += uSrcXYZ * uSrcL * fres(co);
    xyz += W65 * uEnv * fres(co);
    float TT = Tin * Tout;
    if (data < 0.5){
      if (inMirror) xyz += uSrcXYZ * uSrcL * TT * 0.84;   // 溝のない鏡の帯（アルミ）
      xyz += W65 * uEnv * TT * 0.84;
    } else {
      vec2 g = normalize(P.xy);
      // 0次（溝のある面のふつうの反射）
      if (inMirror) xyz += uSrcL * TT * cumAt(0, 830.);
      // 回折の次数 ±1〜±3: 目に来る波長の区間を式で出し、累積の表の差をとる
      float s1, s2;
      if (band(D, g, ah, A, B, s1, s2)){
        for (int k = 1; k <= 3; k++){
          for (int sg = -1; sg <= 1; sg += 2){
            float m = float(k * sg);
            float l1 = s1 * uD / m * 1000., l2 = s2 * uD / m * 1000.;
            float lo = min(l1, l2), hi = max(l1, l2);
            if (hi <= 360. || lo >= 830.) continue;
            xyz += uSrcL * TT * (cumAt(k, hi) - cumAt(k, lo));
          }
        }
      }
      // もや: トラックごとにばらばらなピットの並びが、決まらない向きへ散らす分（うすい位相の近似）
      vec2 t = vec2(-g.y, g.x);
      float dg = dot(D, g), dt = dot(D, t), om = PI * A * B;
      vec3 hz = vec3(0.);
      for (int j = 0; j < 16; j++){
        float lu = uHazeNm[j] / 1000.;
        float fx = dg / lu, ft = dt / lu;
        float phi = 4. * PI * uN * uH / lu; float e2 = 2. - 2. * cos(phi);
        float W = uW * sincf(uW * fx);
        float psd = W * W / uD * psdAt(ft) * e2;
        hz += uHazeW[j] * psd / (lu * lu);
      }
      xyz += hz * uSrcL * om * TT * 0.84;
      xyz += W65 * uEnv * TT * 0.84;
    }
  }
  vec3 col = tone(xyz);

  // 拡大したときの模式図（※ 目印）: トラックとピット
  if (uMicro > 0.001 && data > 0.5){
    vec2 off = uMg * uv.x + uMt * uv.y;          // µm（g: 半径の向き, t: トラックに沿う向き）
    float xg = uFracG + off.x, xt = uFracT + off.y;
    float ti = floor(xg / uD + 0.5), x = xg - ti * uD;
    int row = int(mod(ti + uTrackBase, 256.));
    float cell = xt / uT; float ci0 = floor(cell); int col0 = int(mod(ci0, uPitsW));
    vec4 pv = texelFetch(uPits, ivec2(col0, row), 0) * 255.;
    float inPit = 0.;
    if (pv.r > 127.){
      float u = (pv.g + (cell - ci0)) * uT, len = (pv.g + pv.b + 1.) * uT, hw = uW * 0.5;
      float uu = clamp(u, hw, len - hw);
      float dd = length(vec2(x, u - uu)) - hw;   // 角の丸いピット
      inPit = 1. - smoothstep(-uPxUm, uPxUm, dd);
    }
    // ピットが画面の数 px より小さいときは、並びの平均（ピットの列のうす暗い帯）にする（ちらつき・モアレをふせぐ）
    float detail = smoothstep(0.25, 0.6, uW / uPxUm / 8.);
    float avg = 0.5 * (1. - smoothstep(uW * 0.5 - uPxUm, uW * 0.5 + uPxUm, abs(x)));
    inPit = mix(avg, inPit, detail);
    float lineA = 1. - smoothstep(0., uPxUm * 1.2, abs(abs(x) - uD * 0.5));
    vec3 land = vec3(0.16, 0.22, 0.30), pit = vec3(0.05, 0.08, 0.13), edge = vec3(0.45, 0.62, 0.78);
    vec3 m = mix(land, pit, inPit);
    float pe = inPit * (1. - inPit) * 4.;
    m = mix(m, edge, clamp(pe, 0., 1.) * 0.8);
    m = mix(m, vec3(0.30, 0.40, 0.50), lineA * 0.25);
    // 模式図にも、その点の色をうすく重ねる（つながりがわかるように）
    m = mix(m, col, 0.22);
    col = mix(col, m, uMicro);
  }
  o = vec4(col, 1.);
}`,
};
