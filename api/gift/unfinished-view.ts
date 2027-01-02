// How the studio's page of unfinished bookings looks (./unfinished-page.ts for
// what it does, ./unfinished-report.ts for the numbers). The site's colours,
// typeface and logo. Every control is a link or a form that works by itself;
// SCRIPT, the only script the page allows, makes searching, filtering and
// sorting instant.
import { BOOKABLE } from "../../src/content/site";
import { TAG_ALIASES, TAG_MAX, tagName } from "../../src/lib/source-tag";
import { ASKS_DETAILS, TRACKS_START, bookingMatches, DAYS, digits, findable, findBooking, isEmail, linkTo, LINK_PAGES, matches, nameOf, NO_TAG, pagesOf, PAY, payOf, perth, sessionOf, SORTS, sortPeople, sortValue, START, STATE, stepOf, STEPS, TABS, VIEWS, WHO, type Ask, type Booking, type Pay, type Person, type Report, type Sort, type SourceGroup, type SourceRow, type Sources, type Tab, type View, type Who } from "./unfinished-report";

export const PATH = "/api/gift/unfinished";
export const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** One set of line icons, 24 by 24. */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7.5 8 6 8-6"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.700a2 2 0 0 1 2-2.2Z"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M15 9V6.500A2.500 2.500 0 0 0 12.500 4h-6A2.500 2.500 0 0 0 4 6.500v6A2.500 2.500 0 0 0 6.500 15H9"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  undo: '<path d="M9 7 4.500 11.500 9 16"/><path d="M5 11.500h9a5 5 0 0 1 0 10h-2"/>',
  down: '<path d="m6 9.500 6 6 6-6"/>',
  sort: '<path d="M12 19V5M6.500 10.500 12 5l5.500 5.500"/>',
  download: '<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.500-8.500M16 7l3 3"/>',
  out: '<path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7M10.500 12H21M17.500 8.500 21 12l-3.500 3.500"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16.200v.1"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="3"/>',
};
export const icon = (name: keyof typeof ICONS) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const STYLE = `
@font-face{font-family:Albert;font-weight:400;font-display:swap;src:url(${PATH}/font-400) format("truetype")}
@font-face{font-family:Albert;font-weight:600;font-display:swap;src:url(${PATH}/font-600) format("truetype")}
:root{--blue:#0f75bc;--blue-deep:#0b5c95;--red:#ef4036;--red-ink:#b9241b;--navy:#06314e;--soft:#43606f;--ground:#e6eff8;--sky:#d4e6f5;--rule:#d3dfe9;--tint:#f3f8fc;--ease:cubic-bezier(.16,1,.3,1)}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--ground);color:var(--navy);font:400 1rem/1.5 Albert,"Helvetica Neue",Arial,sans-serif;caret-color:var(--blue)}
::selection{background:var(--sky)}[hidden]{display:none!important}h1,h2,p,ol,ul,dl,dd,table{margin:0;padding:0}ol,ul{list-style:none}b,strong,h1,h2,th{font-weight:600}
h1{font-size:1.9rem;line-height:1.15;letter-spacing:-.02em;text-wrap:balance}h2{font-size:1.25rem;line-height:1.3;letter-spacing:-.01em}
a{color:var(--blue-deep);text-underline-offset:3px;text-decoration-thickness:1px}.soft{color:var(--soft)}.small{font-size:.875rem}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.i{flex:none;width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
:focus-visible{outline:3px solid var(--blue);outline-offset:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border:0;border-radius:22px;background:var(--blue);color:#fff;font:600 .95rem/1 Albert,"Helvetica Neue",Arial,sans-serif;text-decoration:none;white-space:nowrap;cursor:pointer;transition:background .18s,color .18s,transform .18s var(--ease)}
.btn:hover{background:var(--navy)}.btn:active{transform:scale(.97)}.btn[disabled]{opacity:.7;cursor:progress}.btn.quiet{background:var(--ground);color:var(--navy)}.btn.quiet:hover{background:var(--sky)}
.icon{display:inline-grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:none;color:var(--blue-deep);cursor:pointer;transition:background .18s}.icon:hover{background:var(--sky)}.icon .i{width:18px;height:18px}.icon.done{color:#1b7a43}
.top{position:sticky;top:0;z-index:5;background:#fff;border-bottom:1px solid var(--rule)}.top>div{display:flex;align-items:center;justify-content:space-between;max-width:1280px;margin:0 auto;padding:10px 24px}.top img{display:block;width:150px;height:auto}
.me{position:relative}.me summary{display:flex;align-items:center;gap:10px;min-height:44px;padding:4px 10px 4px 4px;border-radius:24px;cursor:pointer;list-style:none;transition:background .18s}.me summary::-webkit-details-marker{display:none}.me summary:hover,.me[open] summary{background:var(--ground)}.me summary>.i{width:16px;height:16px;transition:transform .2s var(--ease)}.me[open] summary>.i{transform:rotate(180deg)}
.face{flex:none;display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--sky);color:var(--navy);font-weight:600;font-size:.875rem;letter-spacing:.01em}.me .face{background:var(--navy);color:#fff}
.menu{position:absolute;right:0;top:calc(100% + 8px);width:280px;padding:8px;border-radius:16px;background:#fff;box-shadow:0 14px 40px -8px rgb(6 49 78/.28),0 2px 6px rgb(6 49 78/.08)}.menu>p{padding:8px 12px 12px;border-bottom:1px solid var(--rule);margin-bottom:8px;overflow-wrap:anywhere}
.menu a,.menu button{display:flex;align-items:center;gap:12px;width:100%;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:none;color:var(--navy);font:inherit;text-align:left;text-decoration:none;cursor:pointer}.menu a:hover,.menu button:hover{background:var(--ground)}.menu form button{color:var(--red-ink)}.menu form button:hover{background:#fdeeed}
main{max-width:1280px;margin:0 auto;padding:32px 24px 72px}.head{display:flex;flex-wrap:wrap;gap:20px 32px;align-items:flex-end;justify-content:space-between}.head p{max-width:62ch;margin-top:8px;font-size:1.0625rem;color:var(--soft)}.head p b{color:var(--navy)}
.seg{display:flex;padding:4px;border-radius:24px;background:#fff}.seg a{display:grid;place-items:center;min-height:40px;padding:0 16px;border-radius:20px;color:var(--navy);font-size:.95rem;text-decoration:none;white-space:nowrap;transition:background .18s}.seg a:hover{background:var(--ground)}.seg a[aria-current]{background:var(--navy);color:#fff;font-weight:600}
.panel{margin-top:20px;padding:24px;border-radius:20px;background:#fff}.row{display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:.875rem;color:var(--soft)}.key span{display:inline-flex;align-items:center;gap:7px}.key i{width:12px;height:12px;border-radius:3px;background:var(--blue)}.key .l{background:var(--red)}.key .r{background:#b7cddf}
.trip{display:grid;grid-template-columns:repeat(var(--cols,5),1fr);gap:0 10px;margin-top:20px}.trip .where{grid-column:span var(--span,2);padding-bottom:8px;border-bottom:2px solid var(--sky);font-weight:600;font-size:.95rem}.trip .where+.where{border-color:var(--navy)}
.leg{display:block;padding:14px 12px 12px;border-radius:14px;color:inherit;text-decoration:none;transition:background .18s}a.leg:hover{background:var(--tint)}a.leg[aria-current]{background:var(--ground);box-shadow:inset 0 0 0 2px var(--blue)}
.leg .name{display:block;font-weight:600}.leg .bars{display:flex;flex-direction:column;justify-content:flex-end;gap:2px;height:132px;margin:10px 0}.leg .bars i{display:block;flex:none;background:var(--blue)}.leg .bars .l{border-radius:5px 5px 0 0;background:var(--red)}.leg .bars .only{border-radius:5px 5px 0 0}.leg.end .bars i{background:var(--navy)}
.leg .got{display:block}.leg .got b{font-size:1.25rem}.leg .went{display:block;color:var(--red-ink);font-size:.95rem}.leg.end .went{color:var(--soft)}
.tabs{display:flex;gap:4px;margin:18px -8px 0;overflow-x:auto;scrollbar-width:none}.tabs a{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 14px;border-radius:22px;color:var(--soft);text-decoration:none;white-space:nowrap;transition:background .18s}.tabs a:hover{background:var(--ground)}.tabs a span{padding:1px 8px;border-radius:10px;background:var(--ground);font-size:.8125rem;font-variant-numeric:tabular-nums}.tabs a[aria-current]{background:var(--ground);color:var(--navy);font-weight:600}.tabs a[aria-current] span{background:var(--navy);color:#fff}
.tools{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.find{position:relative;flex:1 1 280px}.find>.i{position:absolute;left:15px;top:13px;color:var(--soft);pointer-events:none}.find input{padding-left:44px;padding-right:44px}.find .icon{position:absolute;right:5px;top:5px}
input,select{width:100%;min-height:46px;padding:0 14px;border:1.5px solid #8fa9bb;border-radius:12px;background:#fff;color:var(--navy);font:inherit;transition:border-color .18s}input:hover,select:hover{border-color:var(--blue)}input:focus,select:focus{outline:3px solid var(--sky);outline-offset:0;border-color:var(--blue)}input::placeholder{color:#5b7585}input[type=search]::-webkit-search-cancel-button{display:none}
.pick{position:relative;flex:0 1 230px}.pick select{appearance:none;padding-right:40px;text-overflow:ellipsis}.pick .i{position:absolute;right:13px;top:13px;pointer-events:none}.only-phone{display:none}
.showing{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;min-height:32px;margin-top:12px}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:middle}th{padding:8px 16px 8px 0;border-bottom:1px solid var(--rule);font-size:.875rem;color:var(--soft);white-space:nowrap}
th a{display:inline-flex;align-items:center;gap:5px;min-height:32px;color:inherit;text-decoration:none}th a:hover{color:var(--navy)}th .i{width:15px;height:15px;opacity:0;transition:transform .2s var(--ease),opacity .18s}th a:hover .i{opacity:.5}th[aria-sort]{color:var(--navy)}th[aria-sort] .i{opacity:1}th[aria-sort=descending] .i{transform:rotate(180deg)}
.people td{padding:14px 16px 14px 0;border-bottom:1px solid var(--rule)}.people tbody tr{transition:background .18s}.people tbody tr:hover{background:var(--tint)}.people td:last-child,.people th:last-child{padding-right:0;text-align:right}
.who{display:flex;align-items:center;gap:12px}.who b{display:block;overflow-wrap:anywhere}.line{display:flex;align-items:center;gap:2px;min-height:32px}.line a{overflow-wrap:anywhere}.line a:first-child{display:inline-flex;align-items:center;gap:8px}.line .i{width:17px;height:17px;color:var(--soft)}.line .icon .i{color:inherit}
.dots{display:grid;grid-template-columns:repeat(var(--n,5),22px);gap:3px;margin-bottom:6px}.dots i{height:6px;border-radius:3px;background:var(--rule)}.dots .on{background:var(--blue)}.dots .at{background:var(--red)}.at-name{display:block;font-weight:600;line-height:1.3}
.none{padding:40px 16px;text-align:center}.none p{max-width:48ch;margin:6px auto 0;color:var(--soft)}.none .btn{margin-top:16px}
.two{display:grid;grid-template-columns:3fr 2fr;gap:20px;align-items:start}.two .panel{min-width:0}.figures td,.figures th{padding:11px 14px 11px 0;border-bottom:1px solid var(--rule)}.figures tr:last-child td{border:0}.figures .n{text-align:right;font-variant-numeric:tabular-nums}.figures td:last-child,.figures th:last-child{padding-right:0}.share{display:flex;align-items:center;gap:10px;justify-content:flex-end}.share i{flex:0 0 90px;height:8px;border-radius:4px;background:linear-gradient(var(--blue),var(--blue)) no-repeat left/calc(var(--p)*1%) 100%,var(--ground)}.share b{min-width:3ch;font-weight:400}
.chart{position:relative;display:flex;align-items:stretch;gap:2px;height:170px;margin-top:26px;padding-right:30px;border-bottom:1px solid #8fa9bb}.chart .line-y{position:absolute;left:0;right:0;border-top:1px solid var(--rule);font-size:.8125rem;color:var(--soft)}.chart .line-y span{position:absolute;right:0;bottom:1px}
.day{position:relative;z-index:1;flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px;min-width:0;padding:0;border:0;background:none;font:inherit;color:inherit}.day:hover{background:var(--tint)}.day i{display:block;width:min(100%,22px);background:var(--blue)}.day .r{background:#b7cddf}.day i:first-of-type{border-radius:4px 4px 0 0}
.day span{position:absolute;z-index:2;bottom:calc(100% - 34px);left:50%;translate:-50% 0;padding:8px 12px;border-radius:10px;background:var(--navy);color:#fff;font-size:.875rem;line-height:1.4;text-align:left;white-space:nowrap;opacity:0;pointer-events:none;transition:opacity .15s}.day:hover span,.day:focus-visible span{opacity:1}.day.near-l span{left:0;translate:0}.day.near-r span{left:auto;right:0;translate:0}.ends{display:flex;justify-content:space-between;margin-top:6px;padding-right:30px}
.views{display:flex;gap:4px;padding:4px;margin-bottom:22px;border-radius:24px;background:#fff;width:max-content}.views a{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 20px;border-radius:20px;color:var(--navy);font-weight:600;text-decoration:none;transition:background .18s}.views a:hover{background:var(--ground)}.views a[aria-current]{background:var(--blue);color:#fff}
.bk td{padding:14px 16px 14px 0;border-bottom:1px solid var(--rule);vertical-align:top}.bk tbody tr{transition:background .18s}.bk tbody tr:hover{background:var(--tint)}.bk td:last-child,.bk th:last-child{padding-right:0}.bk tr.off .what b{text-decoration:line-through;text-decoration-thickness:1px}
.tag{display:inline-block;padding:2px 10px;border-radius:12px;background:var(--ground);color:var(--navy);font-size:.8125rem;font-weight:600;white-space:nowrap}.tag.web{background:var(--sky);color:var(--blue-deep)}.tag.off{background:#fdeeed;color:var(--red-ink)}.tags{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px}
.tag.src{background:#fff;box-shadow:inset 0 0 0 1.5px var(--blue);color:var(--blue-deep)}.camp{display:inline-block;margin-left:6px;font-size:.8125rem;color:var(--soft)}
.src{margin-top:10px}.src th,.src td{padding:12px 14px 12px 0;border-bottom:1px solid var(--rule)}.src td:last-child,.src th:last-child{padding-right:0}.src .n{text-align:right;font-variant-numeric:tabular-nums}.src td.n small{display:block;color:var(--soft);font-size:.8125rem}.src tr.sub td{color:var(--soft);font-size:.95rem}.src tr.sub td:first-child{padding-left:22px}.src tr.untagged td{color:var(--soft)}.src tr.untagged td:first-child b{color:var(--navy)}
.fold{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:-10px 0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.fold .i,.means .i{flex:none;width:18px;height:18px;color:var(--blue-deep);transition:transform .2s var(--ease)}.fold[aria-expanded=true] .i,.means[open] .i{transform:rotate(180deg)}.fold:hover b,.means summary:hover{color:var(--blue-deep)}.fold span{color:var(--soft);font-size:.875rem}
.at-page{display:block;margin-top:2px;color:var(--soft);font-size:.875rem;font-weight:400}.means dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:2px 0 12px}.means dt{font-weight:600}.means dd{color:var(--soft)}.means{margin-top:10px}.means summary{display:inline-flex;align-items:center;gap:8px;min-height:44px;font-weight:600;cursor:pointer;list-style:none}.means summary::-webkit-details-marker{display:none}
.maker{display:grid;grid-template-columns:2fr 1fr 1fr;gap:14px;margin-top:16px}.maker label{display:grid;gap:6px;align-content:start;font-weight:600}.maker label em{font-style:normal;font-weight:400}.made{display:flex;gap:10px;margin-top:14px}.made input{flex:1;min-width:0;background:var(--tint)}
.maker .ask{display:grid;gap:6px;align-content:start;min-width:0}.combo{position:relative;font-weight:600}.combo input{padding-right:40px;text-overflow:ellipsis}.combo>.i{position:absolute;right:13px;top:13px;pointer-events:none}
.combo ul{position:absolute;z-index:4;left:0;right:0;top:calc(100% + 6px);max-height:300px;overflow-y:auto;overscroll-behavior:contain;padding:6px;border-radius:14px;background:#fff;box-shadow:0 14px 40px -8px rgb(6 49 78/.28),0 0 0 1px var(--rule)}.combo ul.up{top:auto;bottom:calc(100% + 6px)}
.combo li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:6px 12px;border-radius:10px;font-weight:400;cursor:pointer}.combo li span{min-width:0;overflow-wrap:anywhere}.combo li.on{background:var(--ground)}.combo li .i{display:none;color:var(--blue-deep)}.combo li.is{font-weight:600}.combo li.is .i{display:block}
.note{display:flex;gap:10px;margin-top:20px;padding:13px 16px;border-radius:14px;background:#fff4e0;color:#6b4300}.note.bad{background:#fdeeed;color:#8c1d12}.note.good{background:#e4f4ea;color:#14552f}
.toast{position:fixed;z-index:9;left:50%;bottom:24px;translate:-50% 0;display:flex;align-items:center;gap:14px;max-width:calc(100vw - 32px);padding:8px 8px 8px 18px;border-radius:28px;background:var(--navy);color:#fff;box-shadow:0 14px 36px -8px rgb(6 49 78/.5);animation:up .3s var(--ease)}.toast .btn{min-height:40px;background:rgb(255 255 255/.16)}.toast .btn:hover{background:rgb(255 255 255/.28)}@keyframes up{from{transform:translateY(14px)}}
.enter{display:grid;grid-template-columns:1fr 1fr;min-height:100vh;min-height:100dvh;background:#fff}.enter .pic{background:var(--navy) url(/_img/images/team/stretchflex-team-reception-tall.jpg.1440.webp) 62% 60%/cover}.enter .side{display:grid;align-content:center;padding:40px 24px}.enter .in{width:100%;max-width:400px;margin:0 auto}.enter img{display:block;width:190px;height:auto;margin-bottom:44px}.enter h1+p{margin-top:8px;color:var(--soft)}
.enter label{display:block;margin-top:18px;font-weight:600}.enter input{margin-top:6px;min-height:50px;font-weight:400}.enter .btn:not(.icon){width:100%;min-height:50px;border-radius:25px;margin-top:24px;font-size:1rem}.secret{position:relative;display:block}.secret .icon{position:absolute;right:7px;bottom:7px}.secret input{padding-right:50px}.enter .links{margin-top:20px}
@media(max-width:1040px){.two{grid-template-columns:1fr;gap:0}main{padding:24px 16px 88px}.top>div{padding:8px 16px}.top img{width:128px}.me summary b{display:none}.panel{padding:20px 16px;border-radius:18px}.seg{width:100%}.seg a{flex:1;padding:0 8px}h1{font-size:1.65rem}
.trip{grid-template-columns:1fr;margin-top:12px}.trip .where{grid-column:1;margin-top:10px;border:0;padding:0 12px}.leg{display:grid;grid-template-columns:1fr auto;gap:0 12px;padding:10px 12px}.leg .bars{grid-column:1/-1;flex-direction:row-reverse;height:14px;margin:6px 0}.leg .bars i{height:100%!important;width:var(--s)}.leg .bars .l{border-radius:0 5px 5px 0}.leg .bars .only{border-radius:0 5px 5px 0}.leg .got{order:-1}.leg .name{order:-2}.trip .w1{order:1}.trip .s1,.trip .s2,.trip .s3,.trip .s4{order:2}.trip .w2{order:3}.trip .s5{order:4}.trip .end{order:5}
.pick{flex:1 1 140px}.only-phone{display:block}.people thead{display:none}.people,.people tbody,.people tr,.people td{display:block}.people tbody tr{padding:16px 0;border-bottom:1px solid var(--rule)}.people tbody tr:hover{background:none}.people td{padding:0;border:0}.people td+td{margin-top:10px;padding-left:48px}.people td:last-child{text-align:left}.people .seen{display:none}.dots{grid-template-columns:repeat(var(--n,5),1fr);max-width:200px}
.src thead{display:none}.src,.src tbody,.src tr{display:block}.src tr{padding:12px 0;border-bottom:1px solid var(--rule)}.src td{display:flex;justify-content:space-between;gap:12px;padding:3px 0;border:0}.src td.n{text-align:right}.src td::before{content:attr(data-label);color:var(--soft);text-align:left}.src td:first-child::before{content:none}.src td:first-child{font-size:1.05rem}.src tr.sub td:first-child{padding-left:0}.src td.n small{display:none}.maker{grid-template-columns:1fr}.made{flex-wrap:wrap}.made .btn{width:100%}
.bk thead{display:none}.bk,.bk tbody,.bk tr,.bk td{display:block}.bk tbody tr{padding:16px 0;border-bottom:1px solid var(--rule)}.bk tbody tr:hover{background:none}.bk td{padding:0;border:0}.bk td+td{margin-top:8px;padding-left:48px}.views{width:100%}.views a{flex:1;justify-content:center}
.enter{grid-template-columns:1fr}.enter .pic{display:none}.enter .side{align-content:start;padding-top:48px}.share i{display:none}.day i{width:100%}}
@media(min-width:1041px){.bk{table-layout:fixed}.bk th:nth-child(1){width:30%}.bk th:nth-child(2){width:27%}.bk th:nth-child(3){width:18%}.people{table-layout:fixed}.people th:nth-child(1){width:17%}.people th:nth-child(2){width:25%}.people th:nth-child(3){width:20%}.people th:nth-child(4){width:13%}.people th:nth-child(5){width:10%}.leg{display:grid;grid-template:auto 1fr auto auto/52px 1fr;gap:0 14px}.leg .name{grid-column:1/-1}.leg .bars{grid-row:2/5;margin-bottom:4px}.leg .got{grid-area:3/2}.leg .went{grid-area:4/2}.leg .bars i{height:var(--s)}.who .ago{display:none}}
@media(min-width:640px) and (max-width:1040px){.people tbody tr{display:grid;grid-template-columns:1.1fr 1.2fr auto;gap:10px 20px;align-items:start}.people tbody tr[hidden]{display:none}.people td+td{margin:0;padding:0}.people td:nth-child(3){grid-area:2/1;padding-left:48px}.people td:nth-child(4){grid-area:2/2}.people td:last-child{grid-area:1/3}}
.roster td{padding:14px 16px 14px 0;border-bottom:1px solid var(--rule);vertical-align:top}.roster tbody tr{transition:background .18s}.roster tbody tr:hover{background:var(--tint)}.roster td:last-child,.roster th:last-child{padding-right:0}.roster .code{font-variant-numeric:tabular-nums;letter-spacing:.04em}
.badge{display:inline-flex;align-items:center;padding:3px 10px;border-radius:12px;background:var(--ground);font-size:.8125rem;font-weight:600;white-space:nowrap}.badge.active{background:#e4f4ea;color:#14552f}.badge.cancel-requested{background:#fff4e0;color:#6b4300}.badge.stopped{background:#fdeeed;color:#8c1d12}.badge.cancelled{color:var(--soft)}
.meter{display:block;width:120px;height:6px;margin:7px 0 5px;border-radius:3px;background:var(--rule);overflow:hidden}.meter i{display:block;height:100%;background:var(--blue)}.meter.full i{background:#1b7a43}
.asks{display:grid;gap:10px;margin-top:20px}.asks .note{margin:0}
.leads td{padding:14px 16px 14px 0;border-bottom:1px solid var(--rule)}.leads tbody tr{transition:background .18s}.leads tbody tr:hover{background:var(--tint)}.leads td:last-child,.leads th:last-child{padding-right:0}
.acts{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;align-items:flex-start}.acts .btn{min-height:40px}.gone summary{list-style:none}.gone summary::-webkit-details-marker{display:none}.gone[open]{flex:1 1 100%}.gone[open] summary{background:var(--sky)}
.sure{margin-top:8px;padding:12px 14px;border-radius:14px;background:var(--ground);text-align:left}.sure p{margin-bottom:10px}.sure .btn{width:100%;background:#b3261a}.sure .btn:hover{background:#8c1d12}
@media(max-width:1040px){.leads thead{display:none}.leads,.leads tbody,.leads tr,.leads td{display:block}.leads tbody tr{padding:16px 0;border-bottom:1px solid var(--rule)}.leads tbody tr:hover{background:none}.leads td{padding:0;border:0}.leads td+td{margin-top:10px;padding-left:48px}.leads .seen{display:none}.leads .ago{display:block}.acts{justify-content:flex-start}}
@media(min-width:1041px){.leads{table-layout:fixed}.leads th:nth-child(1){width:17%}.leads th:nth-child(2){width:25%}.leads th:nth-child(3){width:14%}.leads th:nth-child(4){width:15%}.leads th:nth-child(5){width:9%}}
@media(max-width:1040px){.roster thead{display:none}.roster,.roster tbody,.roster tr,.roster td{display:block}.roster tbody tr{padding:16px 0;border-bottom:1px solid var(--rule)}.roster tbody tr[hidden]{display:none}.roster tbody tr:hover{background:none}.roster td{padding:0;border:0}.roster td+td{margin-top:8px;padding-left:48px}}
.mails td{padding:14px 16px 14px 0;border-bottom:1px solid var(--rule);vertical-align:top}.mails tbody tr{transition:background .18s}.mails tbody tr:hover{background:var(--tint)}.mails td:last-child,.mails th:last-child{padding-right:0;text-align:right}.mails .btn{min-height:40px}.mails .why{display:block;max-width:44ch}.mails .line{min-height:28px;overflow-wrap:anywhere}
.tag.bad{background:#fdeeed;color:var(--red-ink)}.tag.ok{background:#e4f4ea;color:#14552f}.tag.wait{background:#fff4e0;color:#6b4300}
.back{margin:-6px 0 10px}.back a{display:inline-flex;align-items:center;gap:6px;min-height:44px;font-weight:600;text-decoration:none}.back .i{width:18px;height:18px;transform:rotate(90deg)}.one-mail{grid-template-columns:1fr 1fr}.reason{margin-top:14px;padding:13px 16px;border-radius:14px;background:#fdeeed;color:#8c1d12}.reason b{display:block;font-size:.875rem}
.log{display:grid;gap:16px;margin:18px 0;padding:0;list-style:none}.log li{position:relative;padding-left:26px}.log li::before{content:"";position:absolute;left:0;top:6px;width:12px;height:12px;border-radius:50%;background:var(--blue)}.log li+li::after{content:"";position:absolute;left:5px;bottom:calc(100% - 2px);width:2px;height:12px;background:var(--rule)}.log .bad::before{background:var(--red)}.log b,.log span{display:block;overflow-wrap:anywhere}.log code{display:block;margin-top:6px;padding:8px 10px;border-radius:8px;background:var(--ground);font-size:.8125rem;line-height:1.5;overflow-wrap:anywhere}
.facts{display:grid;grid-template-columns:auto 1fr;gap:8px 18px;padding-top:16px;border-top:1px solid var(--rule)}.facts dt{color:var(--soft)}.facts dd{margin:0;overflow-wrap:anywhere}.ways{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
.again{display:grid;gap:16px;margin-top:16px}.again label{display:grid;gap:6px;font-weight:600}.again em{font-style:normal;font-weight:400}.again input,.again textarea{font-weight:400}.again .btn{justify-self:start}.more{margin:10px 0 0;padding:0;list-style:none}.more a{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:12px 0;border-bottom:1px solid var(--rule);color:inherit;text-decoration:none}.more li:last-child a{border:0}.more a:hover b{color:var(--blue-deep)}.more span span{display:block;overflow-wrap:anywhere}.words{margin-top:8px;font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}
textarea{width:100%;padding:12px 14px;border:1.5px solid #8fa9bb;border-radius:12px;background:#fff;color:var(--navy);font:inherit;resize:vertical}textarea:hover{border-color:var(--blue)}textarea:focus{outline:3px solid var(--sky);border-color:var(--blue)}textarea::placeholder{color:#5b7585}
@media(max-width:1040px){.one-mail{grid-template-columns:1fr}.mails thead{display:none}.mails,.mails tbody,.mails tr,.mails td{display:block}.mails tbody tr{padding:16px 0;border-bottom:1px solid var(--rule)}.mails tbody tr[hidden]{display:none}.mails tbody tr:hover{background:none}.mails td{padding:0;border:0}.mails td+td{margin-top:8px;padding-left:48px}.mails td:last-child{text-align:left}}
@media(min-width:1041px){.mails{table-layout:fixed}.mails th:nth-child(1){width:27%}.mails th:nth-child(2){width:22%}.mails th:nth-child(4){width:12%}.mails th:nth-child(5){width:14%}}
@media(max-width:560px){.again .btn{width:100%;justify-self:stretch}.views{width:auto}.views a{flex:1;justify-content:center;padding:0 8px}}
@media(max-width:480px){.views{gap:2px}.views a{padding:0 5px;font-size:.8125rem}}
@media(max-width:352px){.views{gap:0}.views a{padding:0 2px;font-size:.75rem}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}`;

/** Runs on both pages. Keeps the address, the download and the forms in step with what is shown. */
const SCRIPT = `
const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
const tagOk=(t,want)=>!want||(want==="${NO_TAG}"?!t:t===want);
$$("form").forEach(f=>f.addEventListener("submit",()=>{const b=$("button[data-busy]",f);if(b)setTimeout(()=>{b.disabled=true;b.textContent=b.dataset.busy})}));
addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
$$("[data-show]").forEach(b=>{b.hidden=false;b.onclick=()=>{const i=$("input",b.parentNode),on=i.type==="password";i.type=on?"text":"password";b.setAttribute("aria-pressed",on);b.setAttribute("aria-label",on?"Hide password":"Show password")}});
const me=$(".me");if(me){addEventListener("click",e=>{if(!me.contains(e.target))me.open=false});addEventListener("keydown",e=>{if(e.key==="Escape"&&me.open){me.open=false;$("summary",me).focus()}})}
const roster=$(".roster");
if(roster){
 const q=$("#mq"),rows=$$("tbody tr",roster),n=$("#mcount");
 if(q){q.addEventListener("input",()=>{const w=q.value.trim().toLowerCase().split(" ").filter(Boolean);let shown=0;for(const r of rows){const ok=w.every(x=>r.dataset.find.includes(x));r.hidden=!ok;shown+=ok}n.textContent=shown+(shown===1?" member":" members");$("#mnone").hidden=!!shown;roster.hidden=!shown});q.form.addEventListener("submit",e=>e.preventDefault())}
 $$("[data-copy]").forEach(b=>{if(!navigator.clipboard)return;b.hidden=false;b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy)}catch{return}const was=b.innerHTML;b.innerHTML=$("#tick").innerHTML;b.classList.add("done");setTimeout(()=>{b.innerHTML=was;b.classList.remove("done")},1600)}});
}
const list=$(".people");
if(list){
 const start=JSON.parse(list.dataset.start),body=$("tbody",list),rows=$$("tr",body),q=$("#q"),by=$("#by"),ses=$("#session"),tg=$("#tag");let a=JSON.parse(list.dataset.ask);
 const url=()=>{const p=new URLSearchParams({days:a.days});if(a.tab!=="contact")p.set("tab",a.tab);if(a.step)p.set("step",a.step);if(a.session)p.set("session",a.session);if(a.tag)p.set("tag",a.tag);if(a.q)p.set("q",a.q);if(a.sort!=="last"||a.dir!=="down"){p.set("sort",a.sort);p.set("dir",a.dir)}return "?"+p};
 const draw=()=>{
  const words=a.q.toLowerCase().split(/\\s+/),num=a.sort==="last"||a.sort==="step",of=r=>r.dataset[a.sort];let shown=0,inTab=0;
  rows.sort((x,y)=>{const v=of(x),w=of(y);if(!v!==!w)return v?-1:1;return (num?v-w:v<w?-1:v>w?1:0)*(a.dir==="up"?1:-1)});body.append(...rows);
  for(const r of rows){const d=r.dataset,t=d.tab===a.tab,ok=t&&(!a.step||+d.step===a.step)&&(!a.session||d.session===a.session)&&tagOk(d.tag,a.tag)&&words.every(w=>d.find.includes(w));r.hidden=!ok;inTab+=t;shown+=ok}
  list.hidden=!shown;$("#none").hidden=!!shown;$("#tools").hidden=!inTab&&!a.q;
  const f=a.q||a.step||a.session||a.tag;$("#clear").hidden=!f;$("#wipe").hidden=!a.q;
  $("#count").textContent=f?"Showing "+shown+" of "+inTab:inTab+(inTab===1?" person":" people");
  if(!shown){const n=$("#none");const why=a.step&&a.step<=3&&!a.q?"step":f&&inTab?"filter":a.tab;$$("[data-why]",n).forEach(e=>e.hidden=e.dataset.why!==why)}
  $$("[data-tab-link]").forEach(l=>cur(l,l.dataset.tabLink===a.tab));$$("[data-step-link]").forEach(l=>cur(l,+l.dataset.stepLink===a.step));
  $$("th[data-sort]").forEach(t=>{if(t.dataset.sort===a.sort)t.setAttribute("aria-sort",a.dir==="up"?"ascending":"descending");else t.removeAttribute("aria-sort")});
  if(by)by.value=a.sort;ses.value=a.session;if(tg)tg.value=a.tag;const u=url();history.replaceState(null,"",u);$$("[data-sheet]").forEach(l=>l.href="${PATH}/download"+u);$$("input[name=back]").forEach(i=>i.value=u);
  $$(".seg a").forEach(l=>{const p=new URLSearchParams(u.slice(1));p.set("days",l.dataset.days);l.href="?"+p})};
 const cur=(l,on)=>on?l.setAttribute("aria-current","true"):l.removeAttribute("aria-current");
 const set=c=>{a={...a,...c};draw()};
 q.addEventListener("input",()=>set({q:q.value.trim()}));q.form.addEventListener("submit",e=>e.preventDefault());$("#wipe").onclick=()=>{q.value="";set({q:""});q.focus()};
 ses.onchange=()=>set({session:ses.value});if(by)by.onchange=()=>set({sort:by.value,dir:start[by.value]});if(tg)tg.onchange=()=>set({tag:tg.value});
 $$("[data-clear]").forEach(l=>l.onclick=e=>{e.preventDefault();q.value="";set({q:"",step:0,session:"",tag:""})});
 $$("[data-tab-link]").forEach(l=>l.onclick=e=>{e.preventDefault();set({tab:l.dataset.tabLink})});
 $$("[data-step-link]").forEach(l=>l.onclick=e=>{e.preventDefault();const s=+l.dataset.stepLink;set({step:a.step===s?0:s});const t=$("#people").getBoundingClientRect().top;if(a.step&&t>innerHeight-240)$("#people").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"})});
 $$("th[data-sort] a").forEach(l=>l.onclick=e=>{e.preventDefault();const s=l.parentNode.dataset.sort;set({sort:s,dir:s===a.sort?(a.dir==="up"?"down":"up"):start[s]})});
 const toast=$(".toast");if(toast){let t=setTimeout(()=>toast.remove(),9000);toast.onmouseenter=toast.onfocusin=()=>clearTimeout(t)}
 draw();
}
$$("[data-copy]").forEach(b=>{if(!navigator.clipboard)return;b.hidden=false;b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy)}catch{return}const was=b.innerHTML;b.innerHTML=$("#tick").innerHTML;b.classList.add("done");$("#said").textContent="Copied";setTimeout(()=>{b.innerHTML=was;b.classList.remove("done");$("#said").textContent=""},1600)}});
const bk=$(".bk");
if(bk){
 const rows=$$("tbody tr",bk),q=$("#q"),who=$("#who"),tg=$("#tag"),pay=$("#pay"),st=$("#state");let a=JSON.parse(bk.dataset.ask);
 const url=()=>{const p=new URLSearchParams({view:"bookings",days:a.days});if(a.who!=="online")p.set("who",a.who);if(a.tag)p.set("tag",a.tag);if(a.pay)p.set("pay",a.pay);if(a.state)p.set("state",a.state);if(a.q)p.set("q",a.q);return "?"+p};
 const draw=()=>{
  const words=a.q.toLowerCase().split(/\\s+/),f=!!(a.q||a.tag||a.pay||a.state);let shown=0;
  for(const r of rows){const d=r.dataset,ok=(a.who==="all"||d.who===a.who)&&tagOk(d.tag,a.tag)&&(!a.pay||d.pay===a.pay)&&(!a.state||d.state===a.state)&&words.every(w=>d.find.includes(w));r.hidden=!ok;shown+=ok}
  bk.hidden=!shown;$("#none").hidden=!!shown;$$("[data-why]",$("#none")).forEach(e=>e.hidden=(e.dataset.why==="filter")!==f);$("#clear").hidden=!f;$("#wipe").hidden=!a.q;$("#count").textContent=shown+(shown===1?" booking":" bookings");who.value=a.who;pay.value=a.pay;st.value=a.state;if(tg)tg.value=a.tag;
  const u=url();history.replaceState(null,"",u);$$(".seg a").forEach(l=>{const p=new URLSearchParams(u.slice(1));p.set("days",l.dataset.days);l.href="?"+p})};
 q.addEventListener("input",()=>{a={...a,q:q.value.trim()};draw()});q.form.addEventListener("submit",e=>e.preventDefault());
 $("#wipe").onclick=()=>{q.value="";a={...a,q:""};draw();q.focus()};who.onchange=()=>{a={...a,who:who.value};draw()};if(tg)tg.onchange=()=>{a={...a,tag:tg.value};draw()};
 pay.onchange=()=>{a={...a,pay:pay.value};draw()};st.onchange=()=>{a={...a,state:st.value};draw()};
 $$("[data-clear]").forEach(l=>l.onclick=e=>{e.preventDefault();q.value="";a={...a,q:"",tag:"",pay:"",state:""};draw()});
 draw();
}
const ml=$(".mails");
if(ml){
 const rows=$$("tbody tr",ml),q=$("#q"),kind=$("#kind"),to=$("#to");let a=JSON.parse(ml.dataset.ask);
 const url=()=>{const p=new URLSearchParams({view:"emails",days:a.days});if(a.mail!=="bad")p.set("mail",a.mail);if(a.to!=="client")p.set("to",a.to);if(a.kind)p.set("kind",a.kind);if(a.q)p.set("q",a.q);return "?"+p};
 const draw=()=>{
  const words=a.q.toLowerCase().split(/\\s+/),f=!!(a.q||a.kind),n={bad:0,ok:0,wait:0,all:0};
  for(const r of rows){const d=r.dataset,ok=(a.to==="all"||d.to===a.to)&&(!a.kind||d.kind===a.kind)&&words.every(w=>d.find.includes(w));if(ok){n[d.group]++;n.all++}r.hidden=!ok||a.mail!=="all"&&d.group!==a.mail}
  const shown=n[a.mail];ml.hidden=!shown;$("#none").hidden=!!shown;$$("[data-why]",$("#none")).forEach(e=>e.hidden=e.dataset.why!==(f?"filter":a.mail));$("#clear").hidden=!f;$("#wipe").hidden=!a.q;$("#count").textContent=shown+(shown===1?" email":" emails");kind.value=a.kind;to.value=a.to;$("input[name=mail]").value=a.mail;
  $$("[data-mail-link]").forEach(l=>{const t=l.dataset.mailLink;t===a.mail?l.setAttribute("aria-current","true"):l.removeAttribute("aria-current");$("span",l).textContent=n[t]});
  const u=url();history.replaceState(null,"",u);$$("[data-sheet]").forEach(l=>l.href="${PATH}/download"+u);$$(".seg a").forEach(l=>{const p=new URLSearchParams(u.slice(1));p.set("days",l.dataset.days);l.href="?"+p})};
 const set=c=>{a={...a,...c};draw()};
 q.addEventListener("input",()=>set({q:q.value.trim()}));q.form.addEventListener("submit",e=>e.preventDefault());$("#wipe").onclick=()=>{q.value="";set({q:""});q.focus()};
 kind.onchange=()=>set({kind:kind.value});to.onchange=()=>set({to:to.value});
 $$("[data-mail-link]").forEach(l=>l.onclick=e=>{e.preventDefault();set({mail:l.dataset.mailLink})});
 $$("[data-clear]").forEach(l=>l.onclick=e=>{e.preventDefault();q.value="";set({q:"",kind:""})});
 draw();
}
// An email just sent: look again until the mail company has answered, unless something is being typed.
if($("[data-wait]")){const box=$$(".again input,.again textarea"),was=box.map(b=>b.value);setInterval(()=>{if(!document.hidden&&box.every((b,i)=>b.value===was[i]&&b!==document.activeElement))location.reload()},5000)}
$$(".fold").forEach(b=>{const rows=$$("tr.sub").filter(r=>r.dataset.of===b.dataset.fold),set=on=>{b.setAttribute("aria-expanded",on);rows.forEach(r=>r.hidden=!on)};b.onclick=()=>set(b.getAttribute("aria-expanded")!=="true");set(false)});
const mk=$(".maker");
if(mk){
 const AL=${JSON.stringify(TAG_ALIASES)},tidy=v=>{const t=String(v||"").toLowerCase().normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+/,"").slice(0,${TAG_MAX}).replace(/-+$/,"");return AL[t]||t};
 const site=mk.dataset.site,pg=$("#m-page"),so=$("#m-source"),ca=$("#m-campaign"),out=$("#m-link"),cp=$("#m-copy");
 const box=$(".combo"),menu=$("#m-sources"),all=$$("li",menu),own=all.pop();
 let tag=tidy(so.value),name=so.value,before=[tag,name],shown=[],on=null;
 const make=()=>{const c=tidy(ca.value),[path,query]=pg.value.split("?"),p=new URLSearchParams(query||"");if(tag)p.set("source",tag);if(c)p.set("campaign",c);const link=site+path+(String(p)?"?"+p:"");out.value=tag?link:"";cp.dataset.copy=link;cp.disabled=!tag};
 const mark=o=>{on=o;[...all,own].forEach(x=>{x.classList.toggle("on",x===o);x.setAttribute("aria-selected",x===o)});if(!o)return so.removeAttribute("aria-activedescendant");so.setAttribute("aria-activedescendant",o.id);const t=o.offsetTop-6,b=o.offsetTop+o.offsetHeight+6;if(t<menu.scrollTop)menu.scrollTop=t;else if(b>menu.scrollTop+menu.clientHeight)menu.scrollTop=b-menu.clientHeight};
 const take=o=>{tag=o.dataset.tag;name=o.dataset.name;make()};
 const fill=()=>{const typed=so.value.trim(),t=tidy(typed),rank=o=>{const k=o.dataset.tag;return k===t?0:k.startsWith(t)?1:k.includes(t)?2:3};
  shown=t?all.filter(o=>rank(o)<3).sort((x,y)=>rank(x)-rank(y)):[...all];
  if(!shown.length){own.dataset.tag=t;own.dataset.name=typed;own.firstChild.textContent="Use \u201c"+typed+"\u201d";shown=[own]}
  [...all,own].forEach(o=>{o.hidden=!shown.includes(o);o.classList.toggle("is",o.dataset.tag===before[0])});menu.append(...shown);
  if(t){take(shown[0]);mark(shown[0])}else{[tag,name]=before;make();mark(all.find(o=>o.dataset.tag===tag)||null)}};
 const place=()=>{const v=window.visualViewport,r=so.getBoundingClientRect(),top=v?v.offsetTop:0,below=top+(v?v.height:innerHeight)-r.bottom-16,above=r.top-top-84,want=menu.scrollHeight,up=below<want&&above>below;menu.classList.toggle("up",up);menu.style.maxHeight=Math.max(144,Math.min(want,up?above:below))+"px"};
 const show=()=>{if(!menu.hidden)return;before=[tag,name];so.value="";so.placeholder=name;menu.hidden=false;so.setAttribute("aria-expanded","true");menu.scrollTop=0;fill();place()};
 const shut=()=>{if(menu.hidden)return;menu.hidden=true;so.setAttribute("aria-expanded","false");so.removeAttribute("aria-activedescendant");so.value=name;so.placeholder=""};
 so.addEventListener("focus",show);so.addEventListener("click",show);so.addEventListener("blur",shut);
 so.addEventListener("input",()=>{if(menu.hidden){const v=so.value;show();so.value=v}fill()});
 so.addEventListener("keydown",e=>{if(e.isComposing)return;const k=e.key;
  if(k==="ArrowDown"||k==="ArrowUp"){e.preventDefault();if(menu.hidden)return show();const n=shown.length,i=shown.indexOf(on),o=shown[i<0?(k==="ArrowDown"?0:n-1):(i+(k==="ArrowDown"?1:n-1))%n];take(o);mark(o)}
  else if(k==="Enter"){e.preventDefault();if(menu.hidden)return;if(on)take(on);shut();if(matchMedia("(pointer:coarse)").matches)so.blur()}
  else if(k==="Escape"&&!menu.hidden){e.preventDefault();[tag,name]=before;shut();make()}
  else if(menu.hidden&&k.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey)show()});
 menu.addEventListener("mousedown",e=>e.preventDefault());
 menu.addEventListener("mouseover",e=>{const o=e.target.closest("li");if(o&&o!==on)mark(o)});
 menu.addEventListener("click",e=>{const o=e.target.closest("li");if(!o)return;take(o);shut();so.blur()});
 addEventListener("pointerdown",e=>{if(!box.contains(e.target))shut()});
 if(window.visualViewport)visualViewport.addEventListener("resize",()=>{if(!menu.hidden)place()});
 [pg,ca].forEach(e=>e.addEventListener("input",make));mk.addEventListener("submit",e=>e.preventDefault());make();
}`;

export const document = (nonce: string, body: string, title = "Unfinished bookings") =>
  `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#ffffff"><title>${title} | StretchFLEX</title><style>${STYLE}</style></head><body>${body}<script nonce="${nonce}">${SCRIPT}</script></body></html>`;

export const LOGO = `<img src="/wp-content/uploads/2025/11/StretchFlex-logo.webp" width="1223" height="260" alt="StretchFLEX">`;
export const hidden = (name: string, value: string) => `<input type="hidden" name="${name}" value="${esc(value)}">`;

/* ───────────────────────────── signing in ───────────────────────────── */

export const note = (text?: string, kind: "bad" | "good" | "" = "bad") =>
  text ? `<p class="note ${kind}" role="${kind === "good" ? "status" : "alert"}">${icon(kind === "good" ? "check" : "alert")}<span>${esc(text)}</span></p>` : "";
export const field = (name: string, label: string, type: string, auto: string, value = "") => {
  const box = `<input name="${name}" type="${type}" autocomplete="${auto}" value="${esc(value)}" required${name === "code" ? ' inputmode="numeric"' : ""}>`;
  return type === "password"
    ? `<label class="secret">${label}${box}<button type="button" class="icon" data-show hidden aria-label="Show password" aria-pressed="false">${icon("eye")}</button></label>`
    : `<label>${label}${box}</label>`;
};
/** A sign-in page: one form beside the studio's photo. */
export const enterPage = (o: { title: string; lead: string; action: string; fields: string; button: string; busy: string; note?: string; after?: string }) =>
  `<main class="enter" style="max-width:none;padding:0"><div class="side"><div class="in">${LOGO}<h1>${o.title}</h1><p>${o.lead}</p>${o.note ?? ""}<form method="post" action="${PATH}/${o.action}">${o.fields}<button class="btn" data-busy="${o.busy}">${o.button}</button></form>${o.after ? `<p class="links">${o.after}</p>` : ""}</div></div><div class="pic" role="img" aria-label="The StretchFLEX team at reception"></div></main>`;

/* ───────────────────────────── the page ───────────────────────────── */

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-AU")} ${n === 1 ? one : many}`;
export const ago = (iso: string, now: number) => {
  const minutes = Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [Math.round(minutes / 60), "hour"] : [Math.round(minutes / 1440), "day"];
  return `${count(n, unit)} ago`;
};
export const initials = (name: string) => name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
export const current = (on: boolean) => (on ? ' aria-current="true"' : "");

export const topBar = (email: string, sheet: string) =>
  `<header class="top"><div>${LOGO}<details class="me"><summary><span class="face" aria-hidden="true">S</span><b>Studio</b>${icon("down")}<span class="sr">Account menu</span></summary><div class="menu"><p><span class="soft small">Signed in as</span><br><b>${esc(email)}</b></p>${sheet ? `<a data-sheet href="${PATH}/download${sheet}">${icon("download")}Download spreadsheet</a>` : ""}<a href="${PATH}/forgot">${icon("key")}Change password</a><form method="post" action="${PATH}/signout"><button>${icon("out")}Sign out</button></form></div></details></div></header>`;
/** Unfinished bookings, or the bookings made. Each starts afresh: no search carried across. */
export const views = (a: Ask) =>
  `<nav class="views" aria-label="Pages">${(Object.keys(VIEWS) as View[]).map((v) => `<a href="${linkTo(a, { view: v, q: "", tab: "contact", step: 0, session: "", sort: "last", dir: "down", who: "online", tag: "", pay: "", state: "", mail: "bad", to: "client", kind: "" })}"${current(v === a.view)}>${VIEWS[v]}</a>`).join("")}${MEMBERS_LINK}</nav>`;
/** The Members page (./members-view.ts) is the switch's third page. It has its own address, so it is a plain link here. */
const MEMBERS_LINK = `<a href="${PATH}/members">Members</a>`;
export const dates = (a: Ask) =>
  `<nav class="seg" aria-label="Dates">${DAYS.map((d) => `<a data-days="${d}" href="${linkTo(a, { days: d })}"${current(d === a.days)}>${d === 365 ? "1 year" : `${d} days`}</a>`).join("")}</nav>`;

/** The tag of the link someone came in by, as a label (and the campaign, if any). */
const tagLabel = (source?: string, campaign?: string) =>
  source ? `<span class="tag src" title="Came by a link tagged ${esc(source)}">${esc(tagName(source))}</span>${campaign ? `<span class="camp">${esc(campaign)}</span>` : ""}` : "";
/** The filter by tag: shown when any of these came by a tagged link, or one is asked for. */
function tagPick(sources: (string | undefined)[], a: Ask) {
  const tags = [...new Set(sources.filter((t): t is string => Boolean(t)))].sort();
  if (a.tag && a.tag !== NO_TAG && !tags.includes(a.tag)) tags.push(a.tag);
  if (!tags.length && !a.tag) return "";
  return `<div class="pick"><label class="sr" for="tag">Source</label><select id="tag" name="tag"><option value="">All sources</option>${tags.map((t) => `<option value="${esc(t)}"${t === a.tag ? " selected" : ""}>${esc(tagName(t))}</option>`).join("")}<option value="${NO_TAG}"${a.tag === NO_TAG ? " selected" : ""}>No tag</option></select>${icon("down")}</div>`;
}

function personRow(p: Person, a: Ask, now: number, back: string) {
  const name = nameOf(p), s = sessionOf(p), at = stepOf(p), phone = p.phone ?? "", email = p.email ?? "";
  const dial = phone.replace(/[^\d+]/g, "");
  const gone = p.time && Date.parse(p.time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) < now;
  const data = { tab: p.tab, find: findable(p), session: p.session ?? "", tag: p.source ?? "", ...Object.fromEntries((Object.keys(SORTS) as Sort[]).map((k) => [k, String(sortValue[k](p))])) };
  const undo = p.tab === "contacted";
  const copy = (what: string, value: string) => `<button type="button" class="icon" data-copy="${esc(value)}" hidden aria-label="Copy ${what}" title="Copy ${what}">${icon("copy")}</button>`;
  return `<tr${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("")}${matches(p, a) ? "" : " hidden"}>
<td><div class="who"><span class="face" aria-hidden="true">${esc(initials(name) || "?")}</span><span><b>${esc(name || "No name given")}</b><span class="soft small ago">${ago(p.updatedAt, now)}</span></span></div></td>
<td>${email ? `<div class="line">${isEmail(email) ? `<a href="mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Your StretchFLEX booking")}">${icon("mail")}${esc(email)}</a>${copy("email", email)}` : esc(email)}</div>` : ""}${phone ? `<div class="line">${digits(phone).length >= 8 ? `<a href="tel:${esc(dial)}">${icon("phone")}${esc(phone)}</a>${copy("phone number", phone)}` : esc(phone)}</div>` : ""}${!email && !phone ? '<span class="soft">Not given</span>' : ""}</td>
<td>${s ? `<b>${esc(s.name)}</b> <span class="soft">$${s.price}</span>` : '<span class="soft">Not chosen</span>'}${p.time ? `<br><span class="soft small">${esc(perth(p.time))}${gone ? " (now past)" : ""}</span>` : ""}${p.source ? `<br>${tagLabel(p.source, p.campaign)}` : ""}</td>
<td><span class="dots" style="--n:${STEPS.length}" aria-hidden="true">${STEPS.map((x) => `<i${x.step < at.step ? ' class="on"' : x.step === at.step ? ' class="at"' : ""}></i>`).join("")}</span><span class="at-name">${at.name}</span><span class="soft small">${at.where === "Acuity" ? "In Acuity" : "On your website"}${STEPS.some((x) => x.step === at.step) ? `, step ${STEPS.findIndex((x) => x.step === at.step) + 1} of ${STEPS.length}` : ""}</span></td>
<td class="seen"><span title="${esc(perth(p.updatedAt))}">${ago(p.updatedAt, now)}</span></td>
<td>${p.tab === "contact" || undo ? `<form method="post" action="${PATH}/contacted">${hidden("id", p.id)}${hidden("back", back)}${undo ? hidden("undo", "1") : ""}<button class="btn quiet" aria-label="${undo ? "Put back" : "Mark as contacted"}: ${esc(name)}">${icon(undo ? "undo" : "check")}${undo ? "Put back" : "Mark contacted"}</button></form>` : ""}</td></tr>`;
}

function journey(r: Report, a: Ask) {
  const part = (n: number) => (r.visits ? (n / r.visits) * 100 : 0);
  const legs = STEPS.map(({ step, name }, i) => {
    const left = r.left[i], on = r.reached[i] - left;
    return `<a class="leg s${step}" data-step-link="${step}" href="${linkTo(a, { step: a.step === step ? 0 : step })}#people"${current(a.step === step)} title="Show who left at ${name}"><span class="name">${name}</span><span class="bars" aria-hidden="true">${left ? `<i class="l" style="--s:${part(left)}%"></i>` : ""}${on ? `<i${left ? "" : ' class="only"'} style="--s:${part(on)}%"></i>` : ""}</span><span class="got"><b>${r.reached[i]}</b> got here</span><span class="went">${left ? `${left} left here` : "Nobody left here"}</span></a>`;
  });
  return `<section class="panel" aria-labelledby="trip"><div class="row"><h2 id="trip">Where people leave</h2><p class="key"><span><i></i>Carried on</span><span><i class="l"></i>Left here</span></p></div>
<div class="trip" style="--cols:${STEPS.length + 1}"><span class="where w1" style="--span:${STEPS.filter((s) => s.where !== "Acuity").length}">On your website</span><span class="where w2" style="--span:${STEPS.filter((s) => s.where === "Acuity").length}">In Acuity</span><span class="w3"></span>${legs.join("")}<div class="leg end"><span class="name">Booked</span><span class="bars" aria-hidden="true">${r.booked ? `<i class="only" style="--s:${part(r.booked)}%"></i>` : ""}</span><span class="got"><b>${r.booked}</b> booked</span><span class="went">${percent(r.booked, r.visits)}% of visits</span></div></div>
<p class="soft small" style="margin-top:14px">Tap a step to see who left there. ${TRACKS_START ? "Male or female is asked for stretch sessions only; other sessions go straight to choosing a time." : "Choosing a time includes the male or female question on stretch sessions."} Payment is everyone who went on to pay in Acuity.</p></section>`;
}

/** How the chart and the tables name the end of a visit: a booking, or (Members page) a join. */
export const ENDS = { booking: { done: "Booked", did: "booked", left: "Left without booking" }, join: { done: "Joined", did: "joined", left: "Left without joining" } } as const;
type Ends = (typeof ENDS)[keyof typeof ENDS];

export function chart(r: Pick<Report, "columns" | "span">, w: Ends = ENDS.booking) {
  const most = Math.max(...r.columns.map((c) => c.visits), 1);
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => most / s <= 3) ?? 5000;
  const top = Math.ceil(most / step) * step;
  const day = (t: number) => perth(t, { weekday: undefined, hour: undefined, minute: undefined });
  const lines = Array.from({ length: top / step }, (_, i) => `<div class="line-y" style="bottom:${((i + 1) * step * 100) / top}%"><span>${(i + 1) * step}</span></div>`);
  const bars = r.columns.map((c, i) => {
    const near = i < r.columns.length * 0.15 ? " near-l" : i > r.columns.length * 0.85 ? " near-r" : "";
    const when = r.span === 1 ? perth(c.to, { hour: undefined, minute: undefined }) : `${day(c.from + 864e5)} to ${day(c.to)}`;
    return `<button type="button" class="day${near}">${c.visits > c.booked ? `<i class="r" style="height:${((c.visits - c.booked) / top) * 100}%"></i>` : ""}${c.booked ? `<i style="height:${(c.booked / top) * 100}%"></i>` : ""}<span>${when}<br>${count(c.visits, "visit")}, ${c.booked} ${w.did}</span></button>`;
  });
  return `<section class="panel"><div class="row"><h2>Visits ${r.span === 1 ? "each day" : "each week"}</h2><p class="key"><span><i></i>${w.done}</span><span><i class="r"></i>${w.left}</span></p></div>
<div class="chart">${lines.join("")}${bars.join("")}</div><p class="ends soft small"><span>${day(r.columns[0].to)}</span><span>Today</span></p></section>`;
}

export const figures = (title: string, head: string, rows: Report["sessions"], w: Ends = ENDS.booking) =>
  `<section class="panel"><h2>${title}</h2><table class="figures" style="margin-top:10px"><thead><tr><th>${head}</th><th class="n">Visits</th><th class="n">${w.done}</th><th class="n">Share ${w.did}</th></tr></thead><tbody>${rows.map((g) => `<tr><td>${esc(g.name)}</td><td class="n">${g.visits}</td><td class="n">${g.booked}</td><td><span class="share n"><i style="--p:${percent(g.booked, g.visits)}" aria-hidden="true"></i><b>${percent(g.booked, g.visits)}%</b></span></td></tr>`).join("")}</tbody></table></section>`;

/** How a booking was paid for, in a few words. The code itself isn't shown. */
const payment = (b: Booking) => {
  const price = Number(b.price ?? 0), paid = Number(b.amountPaid ?? 0), how = payOf(b);
  if (how === "code") return PAY.code;
  if (how === "paid") return paid ? `Paid $${paid.toLocaleString("en-AU")}` : "Paid";
  return how === "unpaid" ? `Not paid yet, $${price.toLocaleString("en-AU")}` : "Free";
};
/** One of the Bookings page's filters: a list to pick from, the first choice meaning all of them. */
export const choose = (id: string, label: string, all: string, options: [string, string][], value: string) =>
  `<div class="pick"><label class="sr" for="${id}">${label}</label><select id="${id}" name="${id}"><option value="">${all}</option>${options.map(([v, t]) => `<option value="${v}"${v === value ? " selected" : ""}>${t}</option>`).join("")}</select>${icon("down")}</div>`;

function bookingRow(b: Booking, a: Ask, now: number) {
  const name = nameOf(b), phone = b.phone ?? "", email = b.email ?? "", dial = phone.replace(/[^\d+]/g, "");
  const shows = bookingMatches(b, a);
  const copy = (what: string, value: string) => `<button type="button" class="icon" data-copy="${esc(value)}" hidden aria-label="Copy ${what}" title="Copy ${what}">${icon("copy")}</button>`;
  const therapist = b.calendar && !/^stretchflex/i.test(b.calendar) ? ` with ${esc(b.calendar)}` : "";
  const how = b.how ? `<span class="tag${b.how === "Website" ? " web" : ""}">${b.how === "Acuity page" ? "Acuity’s page" : b.how}</span>` : '<span class="tag">Checking</span>';
  return `<tr data-who="${b.who}" data-tag="${esc(b.source)}" data-pay="${payOf(b)}" data-state="${b.canceled ? "off" : "kept"}" data-find="${esc(findBooking(b))}"${b.canceled ? ' class="off"' : ""}${shows ? "" : " hidden"}>
<td><div class="who"><span class="face" aria-hidden="true">${esc(initials(name) || "?")}</span><span><b>${esc(name || "No name")}</b>${email ? `<span class="line">${isEmail(email) ? `<a href="mailto:${encodeURIComponent(email)}">${esc(email)}</a>${copy("email", email)}` : esc(email)}</span>` : ""}${phone ? `<span class="line">${digits(phone).length >= 8 ? `<a href="tel:${esc(dial)}">${esc(phone)}</a>${copy("phone number", phone)}` : esc(phone)}</span>` : ""}</span></div></td>
<td class="what"><b>${esc(b.type ?? "")}</b><br><span class="soft small">${esc(perth(b.datetime ?? ""))}${therapist}</span></td>
<td>${payment(b)}</td>
<td><span class="tags">${how}${tagLabel(b.source, b.campaign)}${b.canceled ? '<span class="tag off">Cancelled</span>' : ""}</span><span class="soft small" title="${esc(perth(b.datetimeCreated ?? ""))}">Booked ${ago(b.datetimeCreated ?? "", now)}</span></td></tr>`;
}

export function bookingsPage(list: Booking[], a: Ask, o: { email: string; now: number; acuityDown: boolean }) {
  const online = list.filter((b) => b.who === "online" && !b.canceled);
  const site = online.filter((b) => b.how === "Website").length, page = online.filter((b) => b.how === "Acuity page").length;
  const studio = list.filter((b) => b.who === "studio" && !b.canceled).length;
  const tagged = online.filter((b) => b.source).length;
  const shown = list.filter((b) => bookingMatches(b, a)).length;
  const filtered = Boolean(a.q || a.tag || a.pay || a.state);
  const pays = (Object.keys(PAY) as Pay[]).filter((p) => p !== "free" || a.pay === "free" || list.some((b) => payOf(b) === "free"));
  const clear = linkTo(a, { q: "", tag: "", pay: "", state: "" });
  const period = a.days === 365 ? "the last year" : `the last ${a.days} days`;
  return `${topBar(o.email, "")}
<main>${views(a)}<div class="head"><div><h1>Bookings</h1><p>${online.length ? `<b>${count(online.length, "booking")}</b> made online in ${period}: ${site} on your website, ${page} on Acuity’s own page.` : `No bookings made online in ${period}.`} ${studio ? `You made ${count(studio, "booking")} in Acuity.` : ""}${tagged ? ` ${count(tagged, "booking")} came by tagged links (see Sources).` : ""}</p></div>${dates(a)}</div>
${o.acuityDown ? note("We couldn’t reach Acuity just now. Please try again in a minute.", "") : ""}
<section class="panel"><form class="tools" role="search">${hidden("view", "bookings")}${hidden("days", String(a.days))}<div class="find">${icon("search")}<label class="sr" for="q">Search</label><input id="q" name="q" type="search" value="${esc(a.q)}" placeholder="Search name, email, phone or session" autocomplete="off"><button type="button" class="icon" id="wipe" aria-label="Clear search"${a.q ? "" : " hidden"}>${icon("x")}</button></div>
<div class="pick"><label class="sr" for="who">Show</label><select id="who" name="who">${(Object.keys(WHO) as Who[]).map((w) => `<option value="${w}"${w === a.who ? " selected" : ""}>${WHO[w]}</option>`).join("")}</select>${icon("down")}</div>${choose("pay", "Payment", "Any payment", pays.map((p) => [p, PAY[p]]), a.pay)}${choose("state", "Status", "Any status", Object.entries(STATE), a.state)}${tagPick(list.map((b) => b.source), a)}</form>
<p class="showing soft small"><span id="count" aria-live="polite">${count(shown, "booking")}</span><a id="clear" data-clear href="${clear}"${filtered ? "" : " hidden"}>Clear search and filters</a></p>
<table class="bk" data-ask="${esc(JSON.stringify(a))}"${shown ? "" : " hidden"}><thead><tr><th>Client</th><th>Session</th><th>Payment</th><th>Booked</th></tr></thead><tbody>${list.map((b) => bookingRow(b, a, o.now)).join("")}</tbody></table>
<div class="none" id="none"${shown ? " hidden" : ""}><div data-why="empty"${filtered ? " hidden" : ""}><h2>No bookings to show</h2><p>Bookings show here as soon as they’re made: on your website, on Acuity’s own page, or by you in Acuity. Cancelled ones stay, marked.</p></div><div data-why="filter"${filtered ? "" : " hidden"}><h2>No match</h2><p>No bookings match your search and filters.</p><a class="btn quiet" data-clear href="${clear}">Clear search and filters</a></div></div>
<p class="soft small" style="margin-top:16px">Newest first, by when they were booked. Your website means the client booked through the steps on stretchflex.au; Acuity’s page means they booked on Acuity’s own scheduling page.</p></section></main>
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}

/* ───────────────────────────── sources ───────────────────────────── */

const money = (n: number) => `$${Math.round(n).toLocaleString("en-AU")}`;

/** One row of the Sources table: a source, one of its campaigns, or the visits with no tag. */
function sourceRow(r: SourceRow, kind: "main" | "sub" | "untagged", name: string) {
  const none = kind === "untagged";
  const cells: [string, string | number][] = [
    ["Arrived", none ? "—" : `${r.arrivals.toLocaleString("en-AU")}${r.arrivals ? `<small>${r.phone} on phones</small>` : ""}`],
    ["Started booking", r.visits],
    ["Gave details", r.details],
    ["Booked", r.booked],
    ["Taken", money(r.taken)],
    ["Booked per arrival", none || !r.arrivals ? "—" : `${percent(r.booked, r.arrivals)}%`],
  ];
  return `<tr${kind === "main" ? "" : ` class="${kind}"`}${kind === "sub" ? ` data-of="${esc(r.source)}"` : ""}><td><div>${name}${kind !== "untagged" && !("campaigns" in r && (r as SourceGroup).campaigns.length) && pagesOf(r) ? `<small class="at-page">Page: ${esc(pagesOf(r))}</small>` : ""}</div></td>${cells.map(([label, value]) => `<td class="n" data-label="${label}">${value}</td>`).join("")}</tr>`;
}

const PLATFORMS = ["instagram", "facebook", "linkedin", "google", "tiktok", "email"];
/** One line of the list under "Where the ad runs". The last, with no tag, is for a place that is not on the list. */
const placeOption = (id: number | string, tag: string) =>
  `<li role="option" id="m-at-${id}" aria-selected="false" data-tag="${esc(tag)}" data-name="${esc(tagName(tag))}"><span>${esc(tagName(tag))}</span>${icon("check")}</li>`;

/** Where visitors came from, by the tags on the studio's links, and a way to make those links. */
export function sourcesPage(r: Sources, a: Ask, o: { email: string; now: number; acuityDown: boolean; site: string }) {
  const period = a.days === 365 ? "the last year" : `the last ${a.days} days`;
  const lead = r.tagged.length
    ? `<b>${count(r.arrivals, "visit")}</b> by tagged links in ${period}, and <b>${count(r.booked, "booking")}</b> from them${r.taken ? `, ${money(r.taken)} paid` : ""}.`
    : `No visits by tagged links in ${period} yet. Make a link below for each ad, so its visits and bookings show here.`;
  const rows = r.tagged.flatMap((g) => [
    sourceRow(g, "main", g.campaigns.length ? `<button type="button" class="fold" data-fold="${esc(g.source)}" aria-expanded="true"><b>${esc(tagName(g.source))}</b><span>${count(g.campaigns.filter((c) => c.campaign).length, "campaign")}</span>${icon("down")}</button>` : `<b>${esc(tagName(g.source))}</b>`),
    ...g.campaigns.map((c) => sourceRow(c, "sub", c.campaign ? `<span class="small">Campaign</span> ${esc(c.campaign)}` : "No campaign")),
  ]);
  const untagged = r.untagged.visits ? sourceRow(r.untagged, "untagged", '<b>No tag</b><br><span class="small">Direct, search and other links</span>') : "";
  const table = `<table class="src"><thead><tr><th>Source</th><th class="n">Arrived</th><th class="n">Started booking</th><th class="n">Gave details</th><th class="n">Booked</th><th class="n">Taken</th><th class="n">Booked per arrival</th></tr></thead><tbody>${rows.join("")}${untagged}</tbody></table>`;
  const first = `${o.site}/?source=instagram`;
  return `${topBar(o.email, "")}
<main>${views(a)}<div class="head"><div><h1>Sources</h1><p>${lead}</p></div>${dates(a)}</div>
${o.acuityDown ? note("We couldn’t reach Acuity just now, so bookings and money taken may be missing. Please try again in a minute.", "") : ""}
<section class="panel"><div class="row"><h2>Where visitors came from</h2>${rows.length || untagged ? `<a class="btn" href="${PATH}/download${linkTo(a)}">${icon("download")}Download spreadsheet</a>` : ""}</div>
${rows.length || untagged ? table : '<div class="none"><h2>Nothing yet</h2><p>Visits show here as soon as someone opens the site by a tagged link.</p></div>'}
<details class="means"><summary>What these numbers mean${icon("down")}</summary><dl><dt>Arrived</dt><dd>Opened your link</dd><dt>Started booking</dt><dd>Looked at session times or a membership</dd><dt>Gave details</dt><dd>Typed their name, phone or email</dd><dt>Booked</dt><dd>Booked a session or joined</dd><dt>Taken</dt><dd>Money they paid</dd></dl><p class="soft small">Phone and walk-in bookings aren’t in this table.</p></details></section>
<section class="panel" id="make"><h2>Make a tagged link</h2><p class="soft" style="margin-top:6px">Use a link like this in each ad, so its visits and bookings show here: one tag per platform, and a campaign to tell ads on the same platform apart.</p>
<form class="maker" data-site="${esc(o.site)}"><label>Page<select id="m-page">${LINK_PAGES.map(([path, name]) => `<option value="${esc(path)}">${esc(name)}</option>`).join("")}</select></label>
<div class="ask"><label for="m-source">Where the ad runs</label><div class="combo"><input id="m-source" value="${esc(tagName(PLATFORMS[0]))}" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="m-sources" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done">${icon("down")}<ul id="m-sources" role="listbox" aria-label="Where the ad runs" hidden>${[...new Set([...PLATFORMS, ...r.tagged.map((g) => g.source)])].map((t, i) => placeOption(i, t)).join("")}${placeOption("own", "")}</ul></div></div>
<label><span>Campaign <em class="soft">(optional)</em></span><input id="m-campaign" placeholder="e.g. jan-intro" autocomplete="off" spellcheck="false"></label></form>
<div class="made"><label class="sr" for="m-link">Your link</label><input id="m-link" readonly value="${esc(first)}"><button type="button" class="btn" id="m-copy" data-copy="${esc(first)}" hidden>${icon("copy")}Copy link</button></div></section></main>
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}

export function dashboard(r: Report, a: Ask, o: { email: string; now: number; done?: Person; acuityDown: boolean }) {
  const back = linkTo(a), contact = r.count("contact"), inTab = r.count(a.tab);
  const rows = sortPeople(r.people, a);
  const shown = rows.filter((p) => matches(p, a)).length;
  const filtered = Boolean(a.q || a.step || a.session || a.tag);
  const why = a.step && a.step <= 3 && !a.q ? "step" : filtered && inTab ? "filter" : a.tab;
  const most = r.left.indexOf(Math.max(...r.left));
  const tip = r.visits >= 10 && r.left[most] ? ` Most people leave at <b>${STEPS[most].name}</b>${STEPS[most].where === "Acuity" ? " in Acuity" : ""}.` : "";
  const says = (key: string, title: string, text: string, button = "") => `<div data-why="${key}"${why === key ? "" : " hidden"}><h2>${title}</h2><p>${text}</p>${button}</div>`;
  const clear = `<a class="btn quiet" data-clear href="${linkTo(a, { q: "", step: 0, session: "", tag: "" })}">Clear search and filters</a>`;
  const undone = o.done && o.done.tab !== "contacted";

  return `${topBar(o.email, back)}
<main>${views(a)}<div class="head"><div><h1>Unfinished bookings</h1><p>${contact ? `<b>${count(contact, "person", "people")} to contact</b>, worth <b>$${r.worth.toLocaleString("en-AU")}</b> if they all book.` : ASKS_DETAILS ? "Nobody to contact right now." : "No new names to contact: clients give their details only in Acuity, which shares nothing until they pay."} ${r.visits ? `<b>${percent(r.booked, r.visits)}%</b> of ${count(r.visits, "visit")} booked.${tip}` : ""}</p></div>
${dates(a)}</div>
${o.acuityDown ? note("We couldn’t check Acuity just now, so some of these people may have booked since. Check Acuity before you call.", "") : ""}
${journey(r, a)}
<section class="panel" id="people" style="scroll-margin-top:80px"><div class="row"><h2>People</h2><a class="btn" data-sheet href="${PATH}/download${back}">${icon("download")}Download spreadsheet</a></div>
<nav class="tabs" aria-label="People">${(Object.keys(TABS) as Tab[]).map((t) => `<a data-tab-link="${t}" href="${linkTo(a, { tab: t })}#people"${current(t === a.tab)}>${TABS[t]}<span>${r.count(t)}</span></a>`).join("")}</nav>
<form class="tools" id="tools" role="search"${inTab || a.q ? "" : " hidden"}>${hidden("days", String(a.days))}${hidden("tab", a.tab)}<div class="find">${icon("search")}<label class="sr" for="q">Search</label><input id="q" name="q" type="search" value="${esc(a.q)}" placeholder="Search name, email, phone or session" autocomplete="off"><button type="button" class="icon" id="wipe" aria-label="Clear search"${a.q ? "" : " hidden"}>${icon("x")}</button></div>
<div class="pick"><label class="sr" for="session">Session</label><select id="session" name="session"><option value="">All sessions</option>${[...new Map(r.people.map((p) => [p.session, sessionOf(p)?.name])).entries()].filter(([, n]) => n).map(([id, n]) => `<option value="${esc(id!)}"${id === a.session ? " selected" : ""}>${esc(n!)}</option>`).join("")}</select>${icon("down")}</div>${tagPick(r.people.map((p) => p.source), a)}
<div class="pick only-phone"><label class="sr" for="by">Sort by</label><select id="by" name="sort">${(Object.keys(SORTS) as Sort[]).filter((s) => s !== "email").map((s) => `<option value="${s}"${s === a.sort ? " selected" : ""}>${s === "last" ? "Newest first" : `Sort: ${SORTS[s].toLowerCase()}`}</option>`).join("")}</select>${icon("down")}</div></form>
<p class="showing soft small"><span id="count" aria-live="polite">${filtered ? `Showing ${shown} of ${inTab}` : count(inTab, "person", "people")}</span><a id="clear" data-clear href="${linkTo(a, { q: "", step: 0, session: "", tag: "" })}"${filtered ? "" : " hidden"}>Clear search and filters</a></p>
<table class="people" data-ask="${esc(JSON.stringify(a))}" data-start="${esc(JSON.stringify(START))}"${shown ? "" : " hidden"}><thead><tr>${(["name", "email", "booking", "step", "last"] as Sort[]).map((s) => `<th data-sort="${s}"${s === "last" ? ' class="seen"' : ""}${s === a.sort ? ` aria-sort="${a.dir === "up" ? "ascending" : "descending"}"` : ""}><a href="${linkTo(a, { sort: s, dir: s === a.sort ? (a.dir === "up" ? "down" : "up") : START[s] })}#people">${SORTS[s]}${icon("sort")}</a></th>`).join("")}<th><span class="sr">Action</span></th></tr></thead><tbody>${rows.map((p) => personRow(p, a, o.now, back)).join("")}</tbody></table>
<div class="none" id="none"${shown ? " hidden" : ""}>${says("contact", "Nobody to contact", ASKS_DETAILS ? "People show here 30 minutes after they stop without booking." : "Clients now type their name and email only in Acuity, which keeps nothing until they pay, so people who leave have no details to show. The steps above still count every visit.")}${says("contacted", "Nobody marked as contacted yet", "When you’ve called or emailed someone, mark them and they move here.")}${says("later", "Nobody yet", "Someone who books after leaving, online, by phone or with you, moves here by itself. We check Acuity each time you open this page.")}${says("nameless", "Nobody here", "People who typed only a name show here. There’s no way to reach them.")}${says("step", "Nobody to show for this step", "People who leave before typing their details haven’t given a name, email or phone, so there’s nobody to contact. They’re still counted above.", clear)}${says("filter", "No match", "Nobody here matches your search and filters.", clear)}</div></section>
${chart(r)}<div class="two">${figures("By session", "Session", r.sessions)}${figures("By device", "Device", r.devices)}</div></main>
${o.done ? `<div class="toast" role="status"><span>${esc(nameOf(o.done) || "Done")} ${undone ? "is back on your list" : "marked as contacted"}</span><form method="post" action="${PATH}/contacted">${hidden("id", o.done.id)}${hidden("back", back)}${undone ? "" : hidden("undo", "1")}<button class="btn">Undo</button></form></div>` : ""}
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}
