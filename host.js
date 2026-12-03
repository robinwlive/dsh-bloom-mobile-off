/**
 * dsh-bloom-mobile-off —— node 半侧。
 *
 * 和 dsh-bloom-theme 一样：这里只有一个空 apply，纯粹为了让
 * cordis-plugin-loader 认得这个包、把它放进 boot graph。
 * 真正的逻辑在浏览器半侧（client.js），由 package.json 的
 * exports["./client"] + dsh.client 让 web 端加载。
 */
const name = 'bloom-mobile-off';

function apply() {}

export { apply, name };
