// ==UserScript==
// @name         AirNavX 移动端增强
// @namespace    https://airnavx.hnatechnic.com/
// @version      0.9.3
// @author       local
// @description  悬浮摇杆、汉堡导航、弹窗（AR / 多条子手册选择）、正文链接一下点按、maximize 图片抽屉、data search 两栏/三栏与结果抽屉、My Library 布局与常用手册快捷搜索、Troubleshooting 移动布局（可折叠搜索条件、Type 单独一行、ATA Ref 三框一排）、搜索详情工具栏横向滚动、IPC/AMM 悬浮窗上下拖动、左下悬浮窗收藏夹（飞机/手册/章节分组）、Access code 页不显示悬浮 UI、手机触摸点按修复、图片单指平移/双指缩放/双击摇杆回中、总览面板、悬浮窗位置可调（本地离线打包）
// @match        http://airnavx.hnatechnic.com/*
// @match        https://airnavx.hnatechnic.com/*
// @grant        GM_cookie
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_setValue
// @run-at       document-start
// @noframes
// ==/UserScript==

(function() {
	"use strict";
	var NotReadyError = class extends Error {
		constructor(r) {
			const o = Error;
			const t = o.stackTraceLimit;
			if (t) o.stackTraceLimit = 0;
			super();
			if (t) o.stackTraceLimit = t;
			this.source = r;
		}
	};
	var StatusError = class extends Error {
		constructor(r, o) {
			try {
				var t = String(o instanceof Error ? o.message : o);
			} catch {}
			super(t, { cause: o });
			this.source = r;
		}
	};
	function unwrapStatusError(r) {
		return r instanceof StatusError ? r.cause : r;
	}
	var REACTIVE_MANUAL_WRITE = 1024;
	var REACTIVE_FRAME_READ = 2048;
	var REACTIVE_MISSED_WAKE = 4096;
	var REACTIVE_REASK = 8192;
	var REACTIVE_STAGED_READ = 16384;
	var REACTIVE_PROBED = 32768;
	var REACTIVE_LANE_DIRTY = 65536;
	var REACTIVE_LANE_READ = 1 << 17;
	var REACTIVE_SCREEN_READ = 1 << 18;
	var REACTIVE_PROBE_UNANSWERED = 1 << 19;
	var REACTIVE_WINDOW = 1 << 21;
	var REACTIVE_AHEAD = 1 << 20;
	var REACTIVE_RELEASE_AFTER = 1 << 22;
	var REACTIVE_OWNER_READS = 1 << 23;
	var CONFIG_HELD_FRAME = 1 << 20;
	var CONFIG_INPUTS_PUBLISHED = 1024;
	var CONFIG_STAGED_ERROR = 1 << 21;
	var CONFIG_VERDICT = 32768;
	var CONFIG_PROMOTED = 1 << 22;
	var CONFIG_MOUNT_AHEAD = 1 << 24;
	var CONFIG_ASYNC = 1 << 29;
	var NOT_PENDING = {};
	var NO_SNAPSHOT = {};
	var defaultContext = {};
	var $REFRESH = Symbol("refresh");
	var NewSet = Set;
	function markDisposal(e) {
		let n = e.pe;
		while (n) {
			n.R |= 32;
			markDisposal(n);
			n = n.Ge;
		}
	}
	var cleanupError;
	function runCleanup(e) {
		try {
			e();
		} catch (e) {
			cleanupError || (cleanupError = [e]);
			schedule();
		}
	}
	function rethrowCleanupError(e) {
		const n = cleanupError;
		cleanupError = void 0;
		if (n && !e) throw n[0];
	}
	function disposeChildren(e, n = false, r) {
		const t = e.R;
		if (t & 64) return;
		if (n) {
			if (!r && e.T !== null && (e.T.me !== null || e.T.Le !== null)) disposeChildren(e, false, true);
			e.R = t | 64;
			if (e.X) {
				clearInFlight(e);
				if (e.m & 1 && e.T?.Re != null || t & 2048 || pendingNodes.length) schedule();
			}
		}
		let l = r ? e.T.me : e.pe;
		if (r) e.T.me = null;
		else e.pe = null;
		while (l) {
			l.l &= -33;
			deleteFromHeap(l, dirtyQueue);
			clearDeps(l);
			l.Me = l;
			disposeChildren(l, true);
			l = l.Ge;
		}
		if (!r) e.be = 0;
		if (n && !r && !(t & 32) && e._parent !== null && !(e._parent.R & 64)) {
			const n = e.Me;
			const r = e.Ge;
			if (n !== null) n.Ge = r;
			else e._parent.pe = r;
			if (r !== null) r.Me = n;
			e.Me = null;
		}
		runDisposal(e, r);
		if (n && e.ze) {
			const n = e.ze;
			e.ze = void 0;
			runCleanup(n);
		}
	}
	function linkChild(e, n) {
		const r = e.pe;
		n.Me = null;
		n.Ge = r;
		if (r !== null) r.Me = n;
		e.pe = n;
	}
	function runDisposal(e, n) {
		const r = n ? e.T.Le : e.ke;
		if (!r) return;
		if (n) e.T.Le = null;
		else e.ke = null;
		if (Array.isArray(r)) for (let e = r.length - 1; e >= 0; e--) runCleanup(r[e]);
		else runCleanup(r);
	}
	function childId(e, n) {
		while (e.l & 4 && e._parent) e = e._parent;
		if (e.id != null) return formatId(e.id, n ? e.be++ : e.be);
		throw new Error();
	}
	function getNextChildId(e) {
		return childId(e, true);
	}
	function inheritId(e, n, r) {
		return e?.id ?? (n ? r?.id : r?.id != null ? getNextChildId(r) : void 0);
	}
	function formatId(e, n) {
		const r = n.toString(36), t = r.length - 1;
		return e + (t ? String.fromCharCode(64 + t) : "") + r;
	}
	function getOwner() {
		return context;
	}
	function cleanup(e, n = context) {
		if (!n) return e;
		if (!n.ke) n.ke = e;
		else if (Array.isArray(n.ke)) n.ke.push(e);
		else n.ke = [n.ke, e];
		return e;
	}
	function disposeRootSelf(e = true) {
		disposeChildren(this, e);
		if (cleanupError && !globalQueue.Y) rethrowCleanupError();
	}
	function createOwner(e) {
		const n = context;
		const r = e?.transparent ?? false;
		const t = {
			id: inheritId(e, r, n),
			l: r ? 4 : 0,
			R: 0,
			Qe: true,
			Ke: n?.Qe ? n.Ke : n,
			pe: null,
			Ge: null,
			Me: null,
			ke: null,
			A: n?.A || defaultContext,
			be: 0,
			T: null,
			_parent: n,
			dispose: disposeRootSelf
		};
		if (n) linkChild(n, t);
		return t;
	}
	function createRoot$1(e, n) {
		const r = createOwner(n);
		return runWithOwner(r, e, disposeRootSelf.bind(r, true));
	}
	function _typeof(o) {
		"@babel/helpers - typeof";
		return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
			return typeof o;
		} : function(o) {
			return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
		}, _typeof(o);
	}
	function toPrimitive(t, r) {
		if ("object" != _typeof(t) || !t) return t;
		var e = t[Symbol.toPrimitive];
		if (void 0 !== e) {
			var i = e.call(t, r || "default");
			if ("object" != _typeof(i)) return i;
			throw new TypeError("@@toPrimitive must return a primitive value.");
		}
		return ("string" === r ? String : Number)(t);
	}
	function toPropertyKey(t) {
		var i = toPrimitive(t, "string");
		return "symbol" == _typeof(i) ? i : i + "";
	}
	function _defineProperty(e, r, t) {
		return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
			value: t,
			enumerable: !0,
			configurable: !0,
			writable: !0
		}) : e[r] = t, e;
	}
	var laneReadHook = null;
	var laneStageHook = null;
	var laneOutcomeHook = null;
	var laneWriteHook = null;
	var applyGuessesHook = null;
	var laneSeamsHook = null;
	var laneCorrectionsHook = null;
	var endLanesHook = null;
	var lanesBlockedHook = null;
	var laneAdoptHook = null;
	var laneServedHook = null;
	var guessing = false;
	var catchHook = null;
	var freshHook = null;
	var hiddenHook = null;
	var boundarySeamHook = null;
	var heldRunHook = null;
	var storeParkHook = null;
	var storeCommitHook = null;
	var releaseMarksHook = null;
	var releaseAmbientMarksHook = null;
	var observeFlightHook = null;
	var holdWorkHook = null;
	var stageMarkHook = null;
	var keepReadersHook = null;
	var attachHook = null;
	var holdStagingHook = null;
	var revertHook = null;
	var passHook = null;
	var wireExternalSourceHook = void 0;
	var externalUntrackHook = void 0;
	var transactions = [];
	function newTransaction(e, o = null) {
		const n = {
			ln: [],
			rn: [[], []],
			fn: [],
			eo: null,
			_parent: o,
			P: e,
			Pe: null,
			tt: 0,
			nt: false,
			nn: null,
			Ue: false,
			un: false,
			I: null
		};
		if (!e) transactions.push(n);
		return n;
	}
	var passLane = null;
	function setPassLane(e) {
		passLane = e;
	}
	var flushTransaction = null;
	var passTx = null;
	function joinPassTx(e, o) {
		if (globalQueue.Y && !o || flushTransaction !== null) return joinFuture(e);
		if (passTx === null) passTx = resolveTx(e);
		else merge(resolveTx(e), passTx);
		schedule();
	}
	function txOf(e) {
		return e.T.Re = resolveTx(e.T.Re);
	}
	function liveTx(e) {
		e = resolveTx(e);
		return transactions.indexOf(e) !== -1 ? e : null;
	}
	function resolveTx(e) {
		while (e.eo !== null) e = e.eo;
		return e;
	}
	function joinFuture(e) {
		if (laneStageHook && e?.P) return;
		const o = e && liveTx(e), n = flushTransaction;
		if (n === null) {
			if (e === null || o) flushTransaction = o || newTransaction(false);
		} else if (o) merge(o, n);
		if (!globalQueue.Y) schedule();
	}
	var adopted = [];
	function merge(e, o) {
		var _o, _o2;
		e = resolveTx(e);
		o = resolveTx(o);
		if (e === o || e.P || o.P) return;
		if (observeFlightHook && adopter) adopted.push(e, o.nt);
		e.eo = o;
		o.tt += e.tt;
		(_o = o).nt || (_o.nt = e.nt);
		append(o.ln, e.ln);
		append(o.rn[0], e.rn[0]);
		append(o.rn[1], e.rn[1]);
		append(o.fn, e.fn);
		if (e.I !== null) append((_o2 = o).I ?? (_o2.I = []), e.I);
		transactions.splice(transactions.indexOf(e), 1);
	}
	function blocked(e) {
		return e.tt !== 0 || blockedBy(e.ln, e) || !!lanesBlockedHook?.(e);
	}
	var judge = null;
	function blockedBy(e, o, n) {
		for (let t = 0; t < e.length; t++) {
			const l = e[t];
			if (!(l.m & 1) || l.R & 64 || l.l & 8192 || l.T.Re !== null && txOf(l) !== o || n && !n(l, o) || guessing && o.P && l.T.se && reasks(l)) continue;
			if (l.i === 1) {
				if (!(observeFlightHook && l.l & -2147483648 && !o.P) && onScreen(l, judge ?? o)) return true;
				continue;
			}
			for (let e = l.o; e !== null; e = e.t) {
				const n = e.u;
				if ((n.i === 1 && n.m & 1 && !(observeFlightHook && n.l & -2147483648 && !o.P) || n.R & 2048 || n.l & 16384 && n.m === 1) && (e.Ne === n.de || n.T?.U != null) && !(n.R & 64) && onScreen(n, judge ?? o)) return true;
			}
		}
		return false;
	}
	function onScreen(e, o) {
		return !hiddenHook?.(e) && !(e.R & 32 && removalStagedBy(e, o));
	}
	function removalStagedBy(e, o) {
		while (e?.R & 32) e = e._parent;
		return e?.l & 256 && e.T?.Re != null && txOf(e) === resolveTx(o);
	}
	var heldTrims = [];
	function heldTrim(e) {
		heldTrims.push(e);
	}
	var deferredZombies = [];
	function deferZombie(e) {
		deleteFromHeap(e, dirtyQueue);
		e.R &= -4;
		deferredZombies.push(e);
	}
	function holdNode(e, o) {
		e.l |= 256;
		list(e, o);
	}
	function list(e, o) {
		const n = ext(e);
		if (n.Re === o) return;
		n.Re = o;
		o.ln.push(e);
	}
	function holdFrame(e, o) {
		for (let n = e.pe; n !== null; n = n.Ge) {
			if (n.T?.Re?.P) continue;
			if (n.X !== void 0) {
				if (!(n.l & 256)) holdNode(n, o);
				n.l |= CONFIG_HELD_FRAME;
			}
			holdFrame(n, o);
		}
	}
	function unhold(e) {
		e.T.Re = null;
		e.l &= -257;
	}
	var dirtyQueue = {
		et: new Array(2e3).fill(void 0),
		p: false,
		Fe: 0,
		Et: 0
	};
	var clock = 0;
	var scheduled = false;
	var halted = false;
	var haltNotified = false;
	var syncDepth = 0;
	var actionDepth = 0;
	var question = 0;
	function schedule() {
		if (halted) {
			notifyHalted();
			return;
		}
		if (scheduled) return;
		scheduled = true;
		if (!syncDepth && !globalQueue.Y) queueMicrotask(flush);
	}
	var ROOT_ERROR_HOOK = Symbol.for("solid-js/root-error-hook");
	var HALTED = "[REACTIVITY_HALTED]";
	function haltReactivity(e) {
		if (halted) return;
		halted = true;
		rethrowCleanupError(true);
		let o = HALTED;
		const n = e !== void 0 && globalThis.reportError;
		n || e === void 0 ? console.error(o) : console.error(o, e);
		n && n(e);
	}
	function notifyHalted() {
		if (haltNotified) return;
		haltNotified = true;
		console.error(HALTED);
	}
	var GlobalQueue = class GlobalQueue {
		constructor() {
			_defineProperty(this, "rn", [[], []]);
			_defineProperty(this, "Y", false);
		}
		flush() {
			if (this.Y) return;
			this.Y = true;
			resyncUnflushedCompanions();
			passLane = null;
			passTx = null;
			try {
				sweepDormant();
				if (revertHook) revertHook();
				runHeap(dirtyQueue, GlobalQueue._e);
				this.settle();
				clock++;
				scheduled = dirtyQueue.Et >= dirtyQueue.Fe || pendingNodes.length !== 0;
				this.run(1);
				this.run(2);
			} finally {
				this.Y = false;
				passTx = null;
			}
		}
		settle() {
			if (laneCorrectionsHook?.()) runHeap(dirtyQueue, GlobalQueue._e);
			const e = flushTransaction;
			flushTransaction = null;
			applyGuessesHook?.(e);
			const o = e !== null && !e.P ? resolveTx(e) : null;
			if (o !== null) {
				const e = pendingNodes.length;
				for (let n = 0; n < e; n++) {
					const e = pendingNodes[n];
					if (!(e.l & 2304) && (e.T === null || e.T.Re === null || !e.T.Re.P)) {
						if (e.ue === NOT_PENDING && e.m & 4 && e.i !== 1) continue;
						if (e.ue !== NOT_PENDING && !(e.m & 5) && e.T?.me == null && e.T?.Le == null && !e.T?.Te && isSame(e, e.le, e.ue)) {
							e.ue = NOT_PENDING;
							e.l &= -129;
							continue;
						}
						holdNode(e, o);
					}
					if (e.l & 128) holdFrame(e, o);
				}
				pendingNodes.length = 0;
				storeParkHook?.(o);
				const n = deferredZombies.splice(0);
				if (observeFlightHook) {
					n.sort((e, o) => e.he - o.he);
					for (const e of n) {
						const o = e.o;
						if ((e.R & 96) === 32 && e.l & 32768 && !(o && o.u === e._parent && !o.t)) recompute(e);
					}
				}
			} else {
				commitPendingNodes();
				for (let e = 0; e < heldTrims.length; e++) {
					const o = heldTrims[e];
					if (o.T?.U == null && !o.Ae) trimStaleDeps(o);
				}
			}
			if (heldTrims.length) heldTrims.length = 0;
			const n = this.rn;
			let t = null;
			if (laneSeamsHook) {
				this.rn = t = [[], []];
				laneSeamsHook(o);
				if (stagedReaders.length) stagedReaders.length = 0;
			}
			this.rn = [[], []];
			for (let e = transactions.length - 1; e >= 0; e--) {
				const o = transactions[e];
				if (blocked(o)) continue;
				if (flushTransaction && resolveTx(flushTransaction) === o) flushTransaction = null;
				transactions.splice(e, 1);
				endLanesHook?.(o);
				land(o);
				e = transactions.length;
			}
			storeCommitHook?.();
			const l = o && liveTx(o);
			releaseAmbientMarksHook?.(l);
			const s = l !== null;
			for (let e = 0; e < 2; e++) {
				if (s) append(l.rn[e], n[e]);
				this.rn[e] = s || t?.[e].length || this.rn[e].length ? (t ? t[e] : []).concat(s ? [] : n[e], this.rn[e]) : n[e];
			}
			if (deferredZombies.length !== 0) {
				const e = deferredZombies.splice(0).sort((e, o) => e.he - o.he);
				for (let o = 0; o < e.length; o++) if (!(e[o].R & 64)) recompute(e[o]);
			}
			boundarySeamHook?.();
		}
		run(e) {
			const o = this.rn[e - 1];
			if (o.length) {
				this.rn[e - 1] = [];
				runQueue(o, e);
			}
		}
		enqueue(e, o, n = passLane) {
			if (e) (n?.P ? n : this).rn[e - 1].push(o);
			schedule();
		}
		notify(e, o, n, t) {
			if (catchHook?.(e, n & o, t)) return true;
			if (o & 1) {
				if (n & 1) {
					if (passLane === null) joinFuture(null);
				}
				return true;
			}
			return false;
		}
	};
	function reruns(e) {
		let o;
		for (let n = 0; n < e.fn.length; n++) {
			const t = e.fn[n];
			const l = t.T?.U?.source;
			if (t.R & 64 || t.m & 2 && (t.i || !(t.l & 8388608)) && l !== t && (l?.m ?? 2) & 2) continue;
			if (t.R & 2048 || observeFlightHook && t.l & 32768) {
				o = 1;
				if (!e.P) t.R &= ~REACTIVE_FRAME_READ;
				t.Ae = false;
				for (let e = t.pe; e !== null; e = e.Ge) if (e.i) e.Ae = false;
				laneAdoptHook?.(t);
				enqueueSub(t);
			}
		}
		e.fn.length = 0;
		return o;
	}
	function land(e) {
		const o = reruns(e);
		if (releaseMarksHook && e.I !== null) releaseMarksHook(e.I);
		for (let o = 0; o < e.ln.length; o++) {
			const n = e.ln[o];
			if (n.T.Re === null || txOf(n) !== e) continue;
			n.T.Re = null;
			commitPendingNode(n);
		}
		if (o) globalQueue.rn[1].push(() => releaseQueues(e));
		else releaseQueues(e);
	}
	function releaseQueues(e) {
		for (let o = 0; o < 2; o++) {
			append(globalQueue.rn[o], e.rn[o]);
			e.rn[o] = [];
		}
	}
	function append(e, o) {
		for (let n = 0; n < o.length; n++) e.push(o[n]);
	}
	var pendingNodes = [];
	var heldRewrites = [];
	var stagedReaders = [];
	function staleReader(e, o) {
		o.fn.push(e);
		e.R |= REACTIVE_FRAME_READ;
	}
	function queuePendingNode(e) {
		pendingNodes.push(e);
		if (!globalQueue.Y) markUnflushedStaged();
	}
	var notifyEpoch = 0;
	function bumpNotifyEpoch() {
		notifyEpoch++;
	}
	function insertSubs(e) {
		e.we = notifyEpoch;
		const n = (e.l & 512) !== 0 && e.T?.De !== void 0;
		for (let o = e.o; o !== null; o = o.t) {
			const t = o.u;
			if (t.R & 4 && o.Ne === t.de && (o !== t._ || !e.X)) t.R |= REACTIVE_MISSED_WAKE;
			if (n && t.l & 8) {
				t.R |= 256;
				continue;
			}
			enqueueSub(t);
			if (t.R & 8388608) markNode(t._parent, 1);
		}
	}
	function reasks(e, o = new NewSet()) {
		return [...e.T.se ?? [e]].every((n) => n === e ? n.T.Ve : o.has(n) || (o.add(n), reasks(n, o)));
	}
	function laneDirty(e, o) {
		insertSubs(e);
		for (let n = e.o; n !== null; n = n.t) {
			const t = n.u;
			let l = t.T?.Re, s = t.i === 1;
			if ((t.m & 5) === 1 && !(t.l & 2048) && (reasks(t) || !t.i && l && !l.P && resolveTx(l) === resolveTx(o._parent))) list(t, l = o);
			if (s && e.l & 32768) t.l |= CONFIG_VERDICT, t.R &= ~REACTIVE_LANE_DIRTY;
			if (l?.P ? sameLane(l, o) || t.R & 32 : t.i) t.R |= REACTIVE_LANE_DIRTY;
		}
	}
	function queueEffectRun(e) {
		e.Ae = true;
		globalQueue.enqueue(e.i, e.W ?? (e.W = GlobalQueue.q.bind(null, e)));
	}
	function sameLane(e, o) {
		return e === o || e.nn !== null && e.nn === o.nn;
	}
	function applyStaged(e) {
		return e.ue !== NOT_PENDING && (e.le = e.ue, e.ue = NOT_PENDING);
	}
	function superseded(e) {
		return !(e.m & 4) && !!e.T?.Ee && !e.T.Ve && (e.ue = NOT_PENDING, true);
	}
	function commitPendingNode(e) {
		if (!e.X) {
			e.l &= -385;
			applyStaged(e);
			return;
		}
		const o = (e.m & 1) !== 0 && (e.ue === NOT_PENDING || superseded(e));
		const n = e.l & CONFIG_STAGED_ERROR;
		if (!o && e.T) e.T.Te = null;
		e.l = o ? e.l & -1048833 | CONFIG_INPUTS_PUBLISHED : e.l & -3147137;
		if (n) {
			const o = e.ue;
			e.ue = NOT_PENDING;
			e.ie = clock + 1;
			notifyStatus(e, 2, o);
		} else if (applyStaged(e)) {
			e.m &= -5;
			if (e.T != null) e.T.Ve = false, e.T.je = NOT_PENDING;
			if (e.i && e.i !== 3) queueEffectRun(e);
		}
		e.Ie = false;
		e.R &= ~REACTIVE_MANUAL_WRITE;
		if (e.T?.U == null) trimStaleDeps(e);
		if (!(e.m & 1)) e.m &= -5;
		if (!o && e.T != null && (e.T.me !== null || e.T.Le !== null)) GlobalQueue.Ce(e, false, true);
	}
	function commitPendingNodes() {
		for (let e = 0; e < pendingNodes.length; e++) {
			const o = pendingNodes[e];
			if (!(o.l & 2304)) commitPendingNode(o);
		}
		pendingNodes.length = 0;
	}
	var globalQueue = new GlobalQueue();
	function flush(e) {
		if (actionDepth > 0) return e ? e() : void 0;
		if (e) {
			syncDepth++;
			try {
				return e();
			} finally {
				try {
					flush();
				} finally {
					syncDepth--;
				}
			}
		}
		if (globalQueue.Y) return;
		if (halted) return;
		while (scheduled) globalQueue.flush();
		rethrowCleanupError();
	}
	function runQueue(e, o) {
		for (let n = 0; n < e.length; n++) e[n](o);
	}
	function enqueueSub(e) {
		if (dirtyQueue.Fe > e.he) dirtyQueue.Fe = e.he;
		insertIntoHeap(e, dirtyQueue);
	}
	function actualInsertIntoHeap(e, t) {
		const E = (e._parent?.Qe ? e._parent.Ke?.he : e._parent?.he) ?? -1;
		if (E >= e.he) e.he = E + 1;
		const n = e.he;
		const I = t.et[n];
		if (I === void 0) t.et[n] = e;
		else {
			const t = I.We;
			t.ve = e;
			e.We = t;
			I.We = e;
		}
		if (n > t.Et) t.Et = n;
	}
	function insertIntoHeap(e, t) {
		let E = e.R;
		if (E & 12) return;
		if (E & 1) e.R = E & -4 | 10;
		else {
			e.R = E | 8;
			if (t.p) markNode(e);
		}
		if (!(E & 16)) actualInsertIntoHeap(e, t);
	}
	function insertIntoHeapHeight(e, t) {
		let E = e.R;
		if (E & 28) return;
		e.R = E | 16;
		actualInsertIntoHeap(e, t);
	}
	function deleteFromHeap(e, t) {
		const E = e.R;
		if (!(E & 24)) return;
		e.R = E & -25;
		const n = e.he;
		if (e.We === e) t.et[n] = void 0;
		else {
			const E = e.ve;
			const I = t.et[n];
			const i = E ?? I;
			if (e === I) t.et[n] = E;
			else e.We.ve = E;
			i.We = e.We;
		}
		e.We = e;
		e.ve = void 0;
	}
	function markHeap(e) {
		if (e.p) return;
		e.p = true;
		for (let t = 0; t <= e.Et; t++) for (let E = e.et[t]; E !== void 0; E = E.ve) if (E.R & 8) markNode(E);
	}
	function markNode(e, t = 2) {
		const E = e.R;
		if ((E & 3) >= t) return;
		e.R = E & -4 | t;
		for (let t = e.o; t !== null; t = t.t) markNode(t.u, 1);
	}
	function runHeap(e, t) {
		e.p = false;
		for (e.Fe = 0; e.Fe <= e.Et; e.Fe++) {
			let E = e.et[e.Fe];
			while (E !== void 0) {
				if (E.R & 8) t(E);
				else adjustHeight(E, e);
				E = e.et[e.Fe];
			}
		}
		e.Et = 0;
	}
	function adjustHeight(e, t) {
		deleteFromHeap(e, t);
		let E = e.he;
		for (let t = e.C; t; t = t.G) {
			const e = t.S;
			if (e.X && e.he >= E) E = e.he + 1;
		}
		if (e.he !== E) {
			e.he = E;
			liftOwned(e, E);
			for (let E = e.o; E !== null; E = E.t) if (E.u !== e._parent) insertIntoHeapHeight(E.u, t);
		}
	}
	function liftOwned(e, t) {
		for (let E = e.pe; E; E = E.Ge) if (E.Qe) liftOwned(E, t);
		else if (E.he <= t) {
			const e = E.R & 24;
			deleteFromHeap(E, dirtyQueue);
			E.he = t + 1;
			if (e) (e & 8 ? insertIntoHeap : insertIntoHeapHeight)(E, dirtyQueue);
			liftOwned(E, t + 1);
		}
	}
	var slotUnobservedHook;
	function unlinkSubs(e) {
		const n = e.S;
		const l = e.G;
		const o = e.t;
		const s = e.en;
		if (o !== null) o.en = s;
		else n.Ze = s;
		if (s !== null) s.t = o;
		else {
			n.o = o;
			if (o === null) {
				if (n.l & 4096) slotUnobservedHook(n);
				else if (n.T?.Ye) runCleanup(n.T.Ye);
				n.X && n.l & 32 && !(n.R & 32) && !(n.m & 1) && (deferredReleases ? deferredReleases.push(n) : unobserved(n));
			}
		}
		return l;
	}
	function trimStaleDeps(e) {
		const n = e._;
		let l = n !== null ? n.G : e.C;
		if (l !== null) {
			do
				l = unlinkSubs(l);
			while (l !== null);
			if (n !== null) n.G = null;
			else e.C = null;
		}
	}
	function clearDeps(e) {
		if (e.C) {
			e._ = null;
			trimStaleDeps(e);
		}
	}
	var deferredReleases = null;
	var deferReleases = (e) => deferredReleases = e;
	function unobserved(e) {
		deleteFromHeap(e, dirtyQueue);
		clearDeps(e);
		disposeChildren(e, true);
	}
	var dormantNodes = new NewSet();
	function sweepDormant() {
		if (dormantNodes.size === 0) return;
		for (const e of dormantNodes) if (!e.o && e.l & 32 && !(e.m & 1) && !(e.R & 96)) unobserved(e);
		dormantNodes.clear();
	}
	function link(e, n) {
		const l = n._;
		if (l !== null && l.S === e) return;
		let o = null;
		const s = n.R & 4;
		if (s) {
			o = l !== null ? l.G : n.C;
			if (o !== null && o.S === e) {
				o.Ne = n.de;
				return n._ = o;
			}
		}
		const r = e.Ze;
		if (r !== null && r.u === n && (!s || r.Ne === n.de)) return;
		const t = n._ = e.Ze = {
			S: e,
			u: n,
			G: o,
			en: r,
			t: null,
			Ne: n.de
		};
		if (l !== null) l.G = t;
		else n.C = t;
		if (r !== null) r.t = t;
		else e.o = t;
		bumpNotifyEpoch();
	}
	function addPendingSource(e, n) {
		var _ext;
		if (e.T?.se?.has(n)) return false;
		((_ext = ext(e)).se ?? (_ext.se = new NewSet())).add(n);
		return true;
	}
	function removePendingSource(e, n) {
		const t = e.T?.se;
		if (!t?.delete(n)) return false;
		if (!t.size) e.T.se = void 0;
		return true;
	}
	function clearInFlight(e) {
		if (e.T !== null) e.T.Ee = null;
	}
	function clearPendingSources(e) {
		if (e.T !== null) e.T.se = void 0;
	}
	function retryReaches(e, n) {
		for (let t = e.C; t; t = t.G) {
			const e = t.S;
			if (!(e.R & 64) && (e === n ? e.m & 1 : e.T?.se?.has(n))) return true;
		}
		return false;
	}
	function parkLoadingWindow(e, n) {
		ext(e).fe = true;
		if (n.source) addPendingSource(e, n.source);
		if (!(e.m & 2)) setPendingError(e, n.source, n);
	}
	function setPendingError(e, n, t) {
		if (!n) {
			if (e.T !== null) e.T.U = null;
			return;
		}
		const r = t instanceof NotReadyError && t.source === n ? t : e.T?.U;
		ext(e).U = r instanceof NotReadyError && r.source === n ? r : new NotReadyError(n);
	}
	function forEachDependent(e, n) {
		for (let t = e.o; t !== null; t = t.t) n(t.u, t);
	}
	function walkDependents(e, n) {
		const t = new NewSet();
		const visit = (e) => {
			const r = t.has(e);
			if (n(e, r) !== false && !r) {
				t.add(e);
				forEachDependent(e, visit);
			}
		};
		forEachDependent(e, visit);
	}
	function releaseIfSettledUnobserved(e) {
		if (e.X && e.l & 32 && !e.o && !(e.R & 32) && !(e.m & 1)) e.R & 8 ? e.R |= REACTIVE_RELEASE_AFTER : unobserved(e);
	}
	function releaseSettledDependents(e) {
		let n;
		walkDependents(e, (e, t) => {
			if (!t && !e.o && e.l & 32) (n ?? (n = [])).push(e);
		});
		if (n) for (const e of n) releaseIfSettledUnobserved(e);
	}
	function stageError(e, n, t) {
		if (!(e.l & 256 || t && e.R & 16384 && globalQueue.Y && !e.rr) || passLane) return false;
		clearPendingSources(e);
		if (e.T) e.T.fe = false;
		if (!((e.m &= 6) & 2)) setPendingError(e);
		e.ue = n instanceof StatusError ? n : new StatusError(e, n);
		e.l |= 128 | CONFIG_STAGED_ERROR;
		settlePendingSource(e);
		schedule();
		return true;
	}
	function settleErroredDependents(e, n) {
		let t = false;
		walkDependents(e, (e, r) => {
			if (!r && e.T?.U === n) {
				enqueueSub(e);
				t = true;
			}
		});
		if (t) schedule();
	}
	function settlePendingSource(e, n = e) {
		removePendingSource(e, n);
		let t = false;
		let r;
		walkDependents(e, (o, s) => {
			if (s || n !== e && retryReaches(o, n) || !removePendingSource(o, n)) return false;
			o.ie = clock;
			const i = o.T?.se?.values().next().value;
			const f = o.m & 2;
			if (i) {
				if (!f) setPendingError(o, i);
			} else {
				o.m &= -2;
				if (!f) setPendingError(o);
				if (o.l & 256 && !(n.m & 1)) joinFuture(txOf(o));
				if (o.T?.fe) {
					enqueueSub(o);
					t = true;
				} else if (storeParkHook) o.rr?.st();
				if (o.T !== null) o.T.fe = false;
				if (!o.o && o.l & 32) (r ?? (r = [])).push(o);
				stageMarkHook?.(o, e);
			}
		});
		if (r) for (const e of r) releaseIfSettledUnobserved(e);
		if (t) schedule();
	}
	function isThenable(e) {
		return e != null && typeof e === "object" && typeof e.then === "function";
	}
	function releaseFlightTeardown(e) {
		const n = e.T?.Se;
		if (n != null) {
			e.T.Se = null;
			n();
		}
	}
	function handleAsync(e, n, t, r) {
		let o = false;
		let s = false;
		if (typeof n === "object" && n !== null) untrack(() => {
			o = n[Symbol.asyncIterator];
			s = !o && isThenable(n);
		});
		if (!s && !o) {
			if (e.T !== null) {
				e.T.Ee = null;
				if (holdWorkHook) e.l &= ~CONFIG_ASYNC;
			}
			e.Ie = false;
			return n;
		}
		ext(e).Ee = n;
		if (holdWorkHook) e.l |= CONFIG_ASYNC;
		e.T.ce = question || 2147483647;
		e.T.se = void 0;
		let i;
		const handleError = (t) => {
			if (e.T?.Ee !== n) return;
			let o = t instanceof NotReadyError;
			if (o && e.Ie) {
				clearInFlight(e);
				parkLoadingWindow(e, t);
				e.ie = clock;
				return;
			}
			if (o || !stageError(e, t)) {
				notifyStatus(e, o ? 1 : 2, t);
				if (!o) disposeChildren(e, false, true);
			}
			if (o) settlePendingSource(e);
			e.ie = clock;
			if (!o) releaseSettledDependents(e);
			r?.(t, o);
		};
		const asyncWrite = (r, o) => {
			if (e.T?.Ee !== n) return;
			if (e.R & 2 && !(holdWorkHook && e.m & 4)) return;
			const s = holdWorkHook && pendingNodes.some((e) => e.ue !== NOT_PENDING);
			const i = e.m & 4;
			landStatus(e);
			if (t) {
				if (!t(r, i, handleError)) return;
			} else setSignal(e, () => r);
			if (e.ue === NOT_PENDING) {
				e.Ie = false;
				trimStaleDeps(e);
			}
			settlePendingSource(e);
			schedule();
			if (o || !s) flush();
			o?.();
		};
		const settleAutodispose = () => {
			if (e.l & 32 && !e.o && !(e.m & 1)) {
				unobserved(e);
				return true;
			}
			return false;
		};
		const consumeIterator = (t, r) => {
			const o = t[Symbol.asyncIterator]();
			let s = false;
			let f = false;
			let u = !r;
			const close = () => {
				if (f) return;
				f = true;
				try {
					const e = o.return?.();
					if (isThenable(e)) e.then(void 0, () => {});
				} catch {}
			};
			cleanup(close, r);
			ext(e).Se = close;
			const iterateOrRelease = () => {
				try {
					if (!settleAutodispose()) iterate();
				} catch (e) {
					handleError(e);
				}
			};
			const iterate = () => {
				let t, r, l = false, a = false, S = true;
				const E = o.next();
				(isThenable(E) ? E : { then: (e) => void e(E) }).then((r) => {
					if (S && u) {
						t = r;
						l = true;
						if (r.done) f = true;
					} else if (e.T?.Ee !== n) return;
					else if (!r.done) {
						s = true;
						asyncWrite(r.value, iterateOrRelease);
					} else {
						f = true;
						if (s) {
							schedule();
							flush();
						} else asyncWrite(void 0);
						settleAutodispose();
					}
				}, (t) => {
					if (S && u) {
						r = t;
						a = true;
					} else if (e.T?.Ee === n) {
						f = true;
						handleError(t);
						settleAutodispose();
					}
				});
				S = false;
				if (a) {
					f = true;
					handleError(r);
					if (u) throw r;
					return true;
				}
				if (l && !t.done) {
					i = t.value;
					s = true;
					return iterate();
				}
				return l && t.done;
			};
			const l = iterate();
			u = false;
			return s || l;
		};
		let f = null;
		const flattenIfIterable = (e, n) => {
			let t = false;
			if (typeof e === "object" && e !== null) untrack(() => {
				t = e[Symbol.asyncIterator];
			});
			if (!t) return false;
			i = void 0;
			const r = consumeIterator(e, n);
			if (!n) f = r;
			return true;
		};
		if (s) {
			let t = false, r = false, o, s = true;
			n.then((r) => {
				if (s) {
					i = r;
					t = true;
				} else {
					try {
						if (e.T?.Ee === n && !(e.R & 64) && flattenIfIterable(r, e)) return;
						asyncWrite(r);
					} catch (e) {
						handleError(e);
					}
					settleAutodispose();
				}
			}, (e) => {
				if (s) {
					o = e;
					r = true;
				} else {
					handleError(e);
					settleAutodispose();
				}
			});
			s = false;
			if (r) {
				handleError(o);
				throw o;
			} else if (!t) f = false;
			else if (!flattenIfIterable(i)) e.Ie = false;
		}
		if (o) flattenIfIterable(n);
		if (f !== null) {
			if (!f) {
				if (e.Ie) return e.le;
				throw new NotReadyError(context);
			}
			e.Ie = false;
		}
		return i;
	}
	function clearStatus(e, n = false) {
		if (e.T?.se) clearPendingSources(e);
		if (e.T?.fe) e.T.fe = false;
		e.m = n ? 0 : e.m & 4;
		if (e.T?.U) setPendingError(e);
		const t = statusNotifierOf(e);
		if (t) t.call(e);
	}
	function landStatus(e, n = false) {
		const t = e.T?.se;
		if (t && (t.delete(e), t.size)) {
			e.T.fe = false;
			if (n) e.m = 1;
			setPendingError(e, t.values().next().value);
		} else clearStatus(e, n);
	}
	function notifyStatus(e, n, t) {
		if (n === 2 && !(t instanceof StatusError) && !(t instanceof NotReadyError)) t = new StatusError(e, t);
		const r = n === 1 && t instanceof NotReadyError && t.source;
		if (r) {
			if (e.m & 2) e.T.Te = e.T.U;
			addPendingSource(e, r);
		} else clearPendingSources(e);
		e.m = n | (n === 2 ? e.m & 12 ? 8 : 0 : n === 1 && e.m & 8 ? 4 : e.m & 4);
		if (r) setPendingError(e, r, t);
		else ext(e).U = t;
		if (guessing && n === 1 && e.l & 8192) {
			if (passLane === null) joinFuture(e.R & 8192 ? null : txOf(e)._parent);
			return;
		}
		const o = statusNotifierOf(e);
		if (o) {
			o.call(e);
			return;
		}
		propagateStatus(e, n, t);
	}
	function propagateStatus(e, n, t) {
		const r = n === 1 && t instanceof NotReadyError && t.source;
		forEachDependent(e, (o, s) => {
			o.ie = clock;
			if (o.l & 16384 || holdWorkHook && (o.l & 32768 || r && o.l & 2097152) && !(r && holdWorkHook(o, e)) || n === 1 && s.Ne !== o.de) {
				if (n !== 1 && removePendingSource(o, e)) settlePendingSource(o, e);
				enqueueSub(o);
				schedule();
				return;
			}
			if (r && o.T?.se?.has(r)) {
				if (passLane === null && (o.l & 2304) === 256 && globalQueue.Y && !freshHook?.(o, r.ie === clock)) joinFuture(txOf(o));
				return;
			}
			if (r || n !== 1 && (o.T?.U !== t || o.T?.se)) {
				if (laneStageHook && passLane !== null) laneStageHook(o, passLane, true, e);
				else {
					queuePendingNode(o);
					if (n === 1 && (o.l & 2304) === 256 && !o.i) if (guessing && o.m & 1 && reasks(o)) unhold(o);
					else joinFuture(txOf(o));
				}
				notifyStatus(o, n, t);
				o.rr?.st(n, t);
			}
		});
	}
	GlobalQueue._e = (e) => {
		if (e.i === 3) {
			deleteFromHeap(e, dirtyQueue);
			e.Ae = true;
			globalQueue.enqueue(2, e.Z);
		} else if (e.R & 32 && !(e.R & 65536)) deferZombie(e);
		else if (laneStageHook && e.R & 32 && laneFrameMember(e)) {
			deleteFromHeap(e, dirtyQueue);
			e.R &= -65540;
		} else if (!(laneAdoptHook && e.T?.He && laneAdoptHook(e, 1))) recompute(e);
	};
	function laneFrameMember(e) {
		let t = e._parent;
		while (t.R & 32) t = t._parent;
		return (t.l & 10240) === 2048 || t.i && t.T?.Re?.P;
	}
	GlobalQueue.Ce = disposeChildren;
	var tracking = false;
	var context = null;
	var snapshotCaptureActive = false;
	var laneRoot;
	var snapshotSources = null;
	function ownerInSnapshotScope(e) {
		while (e) {
			if (e.Oe) return true;
			e = e._parent;
		}
		return false;
	}
	function recompute(e, t = false) {
		bumpNotifyEpoch();
		const n = e.i;
		let o;
		let E = NOT_PENDING;
		const s = passLane;
		const r = laneRoot;
		const l = laneStageHook && (laneRoot = t && (s || r));
		if (laneAdoptHook && !t && e.T) {
			const t = e.T.He;
			if (t ? t !== e.T.Ee && (e.T.He = void 0, 1) : e.l & 2048 && !(e.R & 65536)) laneAdoptHook(e, 2);
		}
		if (laneStageHook) {
			const n = t ? creatorPass(context) : null;
			const o = n?.R | 0;
			if (o & 32768 || n && (n.l & 16777216 && n.m & 4 || n.i === 1 && n._ && hasDep(n, (e) => e.l & 32768, n._))) e.l |= CONFIG_MOUNT_AHEAD;
			setPassLane((e.R & 65536 || (e.l & 10240) === 2048) && e.T?.Re?.P ? e.T.Re : s?._parent.Pe != s && o & 4 ? s : null);
		}
		const a = e.l & CONFIG_STAGED_ERROR;
		let i;
		if (!t) {
			deleteFromHeap(e, dirtyQueue);
			if (laneStageHook && !n && (e.m & 1 || (e.l & 1610612992) === 536871168)) e.l &= ~CONFIG_VERDICT;
			if (e.T !== null) {
				e.T.Ee = null;
				releaseFlightTeardown(e);
			}
			if (e.l & 256) {
				const t = txOf(e);
				if (t.P || e.l & 524288);
				else if (!(e.l & 8421376) || observeFlightHook && !(e.l & 1 << 23) && bornInto(e, t)) joinPassTx(t, freshHook?.(e, e.m & 4));
				else if (t !== flushTransaction && !(e.m & 4 || e.l & 1048576)) {
					if ((E = e.ue) !== NOT_PENDING) insertSubs(e);
					e.ue = NOT_PENDING;
					e.l &= -257;
				}
			}
			if (n === 3 || e.l & 128) {
				const t = deferredReleases;
				deferReleases(o = []);
				disposeChildren(e);
				deferReleases(t);
			} else if (e.pe !== null || e.ke !== null) parkChildren(e);
			if (passHook) {
				i = e.C !== null;
				if (e.T !== null && (e.l & 2097152 || e.T.Ft !== void 0)) passHook(e);
			}
			if (e.l & 2097152) {
				e.ue = NOT_PENDING;
				e.l ^= CONFIG_STAGED_ERROR;
			}
		}
		const I = e.m & 4;
		const _ = e.m & 2 && e.T?.U;
		const u = (e.m & 1) !== 0 && e.T?.se;
		const f = e.T?.se?.has(e);
		let T = false;
		let S = (e.R & 8192) !== 0 && !(e.T !== null && !e.T.Ve && (e.m & 1 || e.ue !== NOT_PENDING && !e.T.Ht && !(e.R & 1024)));
		const A = context;
		context = e;
		e._ = null;
		e.de++;
		const c = e.R & REACTIVE_RELEASE_AFTER;
		e.R = 4 | e.R & (32 | REACTIVE_REASK);
		e.ie = clock;
		let R = e.ue !== NOT_PENDING ? e.ue : e.le;
		let C = e.he;
		let O = false;
		let d = false;
		let D = tracking;
		tracking = true;
		try {
			if (e.l & 64) {
				R = e.X(R);
				if (e.T !== null) e.T.Ee = null;
				e.Ie = false;
			} else {
				const t = e.T?.Ee;
				const n = e.X(R);
				const o = typeof n === "object" && n !== null;
				const E = e.T?.Ee !== t;
				R = E || !o ? n : handleAsync(e, n);
				if (!E && !o) {
					if (e.T !== null) {
						e.T.Ee = null;
						if (holdWorkHook) e.l &= ~CONFIG_ASYNC;
					}
					e.Ie = false;
				}
			}
			if ((e.m !== 0 || e.T !== null) && !(laneServedHook && e.m & 1 && laneServedHook(e, null, true))) clearStatus(e, t);
		} catch (t) {
			const n = t instanceof NotReadyError;
			if (holdWorkHook && (!n || e.Ie)) e.l &= ~CONFIG_ASYNC;
			if (n && e.Ie) parkLoadingWindow(e, t);
			else {
				if (n || !(T = stageError(e, t, true))) {
					if (n) ext(e).fe = true;
					notifyStatus(e, n ? 1 : 2, t);
					if (n && f && !e.T?.Ee) settlePendingSource(e);
				}
				if ((n || T) && u) {
					for (const t of u) if (t !== e && (t.R & 64 || !(e.T?.se?.has(t) && (t.m & 1 || retryReaches(e, t))))) settlePendingSource(e, t);
				}
			}
		} finally {
			tracking = D;
			if (laneStageHook) laneRoot = r;
			O = (e.R & REACTIVE_MISSED_WAKE) !== 0;
			d = !!(e.R & (l ? s || n || !(e.m & 1) ? 128 | REACTIVE_STAGED_READ : 0 : 128));
			if (observeFlightHook) e.l = e.l & 1073709055 | e.R & REACTIVE_PROBED | (e.R & REACTIVE_WINDOW) << 9 | (e.R & REACTIVE_AHEAD) << 11;
			e.R = e.R & (96 | REACTIVE_FRAME_READ | REACTIVE_STAGED_READ | REACTIVE_LANE_READ | REACTIVE_SCREEN_READ | REACTIVE_PROBE_UNANSWERED) | (t ? e.R & 256 : 0);
			context = A;
			if (o) for (const e of o) releaseIfSettledUnobserved(e);
			if (i && !S && e.m & 1) S = !!passHook(e, 1);
			if (e.T !== null) e.T.Ve = S && (e.m & 1) !== 0;
		}
		if (e.R & 64) {
			clearDeps(e);
			clearInFlight(e);
			if (laneStageHook) setPassLane(s);
			return;
		}
		let p = !laneStageHook ? null : passLane;
		const G = !!e.T?.U || T;
		if (laneStageHook && p !== null) {
			if (laneStageHook(e, p, t, G)) setPassLane(p);
			else p = null;
		}
		if (!G) {
			const o = e.ue === NOT_PENDING;
			const E = !o ? e.ue : e.le;
			const s = flushTransaction ?? passTx;
			const r = o && I && !n || !!e.T?.Te || !!(_ && s) || !!a || p !== null && e._parent?.l & 256 || !isSame(e, E, R);
			if (n && r && !(e.R & 262144 && !e.Ae && Object.is(e.ge, R)) && o) {
				e.Ae = !e.T?.U;
				if (!t) globalQueue.enqueue(n, e.W ?? (e.W = GlobalQueue.q.bind(null, e)), p);
			}
			if (laneOutcomeHook && !t && p === null && e.l & 8192 && laneOutcomeHook(e, R, G));
			else if (G);
			else if (r) {
				if (p !== null) {
					if (n && e.ue === NOT_PENDING) e.le = R;
					else e.ue = R;
					if (t && !n) e.m |= 4;
				} else if (t ? !(s !== null && (d || creatorPass(A)?.R & 128)) : n && e.ue === NOT_PENDING) e.le = R;
				else {
					e.ue = R;
					if (_) e.T.Te = _;
					if (t) {
						holdNode(e, s);
						e.m |= 4;
						freshHook?.(e, !l && flushTransaction);
					}
				}
				if (e.o !== null) p !== null ? laneDirty(e, p) : insertSubs(e);
			} else if (e.he != C) for (let t = e.o; t !== null; t = t.t) insertIntoHeapHeight(t.u, dirtyQueue);
			if (!r && !e.T?.U) {
				if (_) settleErroredDependents(e, _);
				if (u) {
					for (const t of u) if (t !== e) settlePendingSource(e, t);
				}
			}
			if (f && !(e.m & 5)) settlePendingSource(e);
		}
		if (t && p === null && d && e.m & 1) {
			const t = flushTransaction ?? passTx;
			t && !t.P && (n && freshHook?.(e) === 2 || holdNode(e, t));
		}
		if (!e.T?.U && (p !== null || e.ue === NOT_PENDING) && !(n && e.Ae)) {
			if (t || n === 3) trimStaleDeps(e);
			else heldTrim(e);
		}
		if (e.ue !== NOT_PENDING || e.T !== null && (e.T.me !== null || e.T.Le !== null) || (e.m & 5) !== 0 && (!t || (e.m & 1) !== 0)) {
			e.l |= 128;
			if (p === null) queuePendingNode(e);
		}
		if (laneStageHook) setPassLane(s);
		if (O) {
			enqueueSub(e);
			schedule();
		}
		if (keepReadersHook && E !== NOT_PENDING && Object.is(R, E)) keepReadersHook(e);
		if (c) releaseIfSettledUnobserved(e);
	}
	function updateIfNecessary(e) {
		if (e.R & 68) return;
		if (e.R & 1) for (let t = e.C; t; t = t.G) {
			const n = t.S;
			if (n.X) updateIfNecessary(n);
			if (e.R & 2) break;
		}
		if (e.R & 2 || e.m & 1 && e.T?.U && e.ie < clock && !e.T?.Ee) recompute(e);
		e.R = e.R & (376 | REACTIVE_MANUAL_WRITE | REACTIVE_FRAME_READ | REACTIVE_STAGED_READ | REACTIVE_LANE_READ | REACTIVE_SCREEN_READ | REACTIVE_PROBE_UNANSWERED);
	}
	function computed(e, t) {
		const n = t?.transparent ?? false;
		const o = t !== null && typeof t === "object" && "loadingValue" in t;
		const E = {
			id: inheritId(t, n, context),
			l: (n ? 4 : 0) | (t?.ownedWrite ? 1 : 0) | (!context || t?.lazy ? 32 : 0) | (t?.sync ? 64 : 0) | (t?.ae ? 2 : 0) | (t?.xe ?? 0) | (snapshotCaptureActive && ownerInSnapshotScope(context) ? 8 : 0),
			ye: t?.equals ?? isEqual,
			ke: null,
			A: context?.A ?? defaultContext,
			be: 0,
			X: e,
			le: o ? t.loadingValue : void 0,
			he: 0,
			ve: void 0,
			We: null,
			C: null,
			_: null,
			de: 0,
			o: null,
			Ze: null,
			_parent: context,
			Ge: null,
			Me: null,
			pe: null,
			R: t?.lazy ? 512 : 0,
			m: o ? 0 : 4,
			ie: clock,
			ue: NOT_PENDING,
			we: -1,
			Ie: o,
			T: null
		};
		if (t?.unobserved) ext(E).Ye = t.unobserved;
		setupComputedNode(E, t);
		return E;
	}
	function ext(e) {
		return e.T ?? (e.T = {
			Ee: null,
			Se: null,
			U: void 0,
			fe: void 0,
			se: void 0,
			Ye: void 0,
			De: void 0,
			me: null,
			Le: null,
			Re: null,
			Ve: false,
			je: NOT_PENDING,
			Be: -1,
			ce: 0,
			Ue: false,
			I: 0,
			Te: null
		});
	}
	var adopter = null;
	function joinPass(e, t) {
		if (observeFlightHook && !flushTransaction) adopter = e, adopted.length = 0;
		e.R |= 128;
		if (t.m & 4 || e.i !== 1) joinPassTx(txOf(t), !e.i && e.m & 4 || freshHook?.(e));
	}
	function frameRead(e, t) {
		const n = observeFlightHook && e.l & 32768;
		const o = laneStageHook && passLane !== null;
		if (laneStageHook && e.l & 16777216 && e.m & 4 && (!o || t.m & 1)) {
			joinPass(e, t);
			return false;
		}
		if (!(n && holdStagingHook(e, t)) && !((!o || e.m & 4 && t.m & 1) && !n && (!(e.l & 1 << 23) || t.l & 1024))) {
			const E = txOf(t);
			if (o && passLane.over && resolveTx(passLane.over) === E && !n) return false;
			if (!(!o && E === flushTransaction && !n || bornInto(e, E))) {
				staleReader(e, E);
				if (o || n) laneServedHook(e, t);
				return true;
			}
		}
		joinPass(e, t);
		return false;
	}
	function bornInto(e, t) {
		return (e.m & 4 || e.l & 1048576) && e.l & 256 && txOf(e) === t;
	}
	function hasDep(e, t, n) {
		for (let o = e.C; o !== null; o = o === n ? null : o.G) if (t(o.S)) return 1;
	}
	var fresh;
	function readsFresh(e, t) {
		return t.ue !== NOT_PENDING && e.l & 32768 && !hasDep(e, (e) => e === t);
	}
	function creatorPass(e) {
		return e !== null && e.Qe ? e.Ke : e;
	}
	function parkChildren(e) {
		markDisposal(e);
		const t = ext(e);
		t.Le = e.ke;
		t.me = e.pe;
		e.ke = null;
		e.pe = null;
		e.be = 0;
	}
	function createEffectNode(e, t, n, o, E) {
		const s = E?.transparent ?? false;
		const r = {
			id: inheritId(E, s, context),
			l: o << 23 | (s ? 4 : 0) | (E?.ownedWrite ? 1 : 0) | (E?.sync ? 64 : 0) | (E?.xe ?? 0) | (snapshotCaptureActive && ownerInSnapshotScope(context) ? 8 : 0),
			ye: false,
			ke: null,
			A: context?.A ?? defaultContext,
			be: 0,
			X: e,
			le: void 0,
			he: 0,
			ve: void 0,
			We: null,
			C: null,
			_: null,
			de: 0,
			o: null,
			Ze: null,
			_parent: context,
			Ge: null,
			Me: null,
			pe: null,
			R: 512,
			m: 4,
			ie: clock,
			ue: NOT_PENDING,
			we: -1,
			Ie: false,
			Ae: false,
			ge: void 0,
			qe: t,
			Je: n,
			ze: void 0,
			i: o,
			T: null
		};
		if (E?.unobserved) ext(r).Ye = E.unobserved;
		setupComputedNode(r, lazyOptions);
		return r;
	}
	var effectStatusNotify = null;
	function setEffectStatusNotify(e) {
		effectStatusNotify = e;
	}
	function statusNotifierOf(e) {
		return e.i ? effectStatusNotify : null;
	}
	var lazyOptions = { lazy: true };
	function setupComputedNode(e, t) {
		e.We = e;
		const n = context?.Qe ? context.Ke : context;
		if (context) linkChild(context, e);
		if (n) e.he = n.he + 1;
		wireExternalSourceHook?.(e);
		!t?.lazy && recompute(e, true);
		if (snapshotCaptureActive && !t?.lazy) {
			if (!(e.m & 1) && !(e.l & 2)) takeSnapshot(e, e.le);
		}
	}
	function signal(e, t) {
		const n = {
			ye: t?.equals ?? isEqual,
			l: (t?.ownedWrite ? 1 : 0) | (t?.ae ? 2 : 0),
			le: e,
			o: null,
			Ze: null,
			ie: clock,
			ue: NOT_PENDING,
			we: -1,
			T: null
		};
		if (t?.unobserved) ext(n).Ye = t.unobserved;
		if (snapshotCaptureActive && !(n.l & 2)) takeSnapshot(n, e);
		return n;
	}
	function isEqual(e, t) {
		return e === t;
	}
	var verdict = null;
	function untrack(e, t) {
		const n = tracking;
		tracking = false;
		try {
			if (externalUntrackHook) return externalUntrackHook(e);
			return e();
		} finally {
			tracking = n;
		}
	}
	var refOwner = 0;
	function runRefCallback(e) {
		const t = refOwner;
		refOwner = context;
		try {
			untrack(e);
		} finally {
			refOwner = t;
		}
	}
	function prepareComputed(e, t) {
		if (e.R & 512) {
			e.R &= -513;
			recompute(e, true);
		} else if (e.R & 64) {
			if (e.l & 32) {
				const t = e._parent;
				if (t !== null) {
					if (t.R & 64) {
						e.l &= -33;
						return;
					}
					if (!(e.R & 32)) linkChild(t, e);
				}
				recompute(e, true);
			}
		}
	}
	function readerSeesCommitted(e, t) {
		return !t || e.ue === NOT_PENDING || t.l & 16;
	}
	var unflushedStaged = false;
	function markUnflushedStaged() {
		unflushedStaged = true;
	}
	function unflushedValue(e) {
		if (globalQueue.Y || e.ue === NOT_PENDING || e.l & 4194304) return NOT_PENDING;
		if (e.l & 256) return e.T.Be === clock ? e.T.je : NOT_PENDING;
		return e.le;
	}
	function stashFlushed(e) {
		const t = e.T;
		if (t.Be !== clock) {
			if (revertHook) heldRewrites.push(e);
			t.je = e.ue;
			t.Be = clock;
			unflushedStaged = true;
		}
	}
	var promotedWrites = [];
	function markLateLinker(e) {
		e.R |= REACTIVE_MISSED_WAKE;
		return true;
	}
	function resyncUnflushedCompanions() {
		unflushedStaged = false;
		if (promotedWrites.length !== 0) {
			for (const e of promotedWrites) e.l &= ~CONFIG_PROMOTED;
			promotedWrites.length = 0;
		}
	}
	function pullComputed(e, t) {
		if (e.he >= dirtyQueue.Fe || e.R & 1) {
			markNode(t);
			markHeap(dirtyQueue);
			updateIfNecessary(e);
		} else if (t.l & 65536) updateIfNecessary(e);
		const n = e.he;
		if (e._parent === t) e.R |= REACTIVE_OWNER_READS;
		else if (n >= t.he) liftOwned(t, t.he = n + 1);
	}
	function servesStaged(e, t, n) {
		return passLane === null && e.m & n.m & 4 && t.ue !== NOT_PENDING && !(t.l & 2097408) && !e.i && (e.R & 4096 || e.ue === NOT_PENDING && e.T?.$e !== clock && (!(e.m & 1) || e.T?.se?.delete(n.T.U.source)) && (ext(e).$e = clock, e.R |= 4096));
	}
	function heldRead$1() {
		return context.R & REACTIVE_FRAME_READ;
	}
	function read(e) {
		let t = context;
		if (t?.Qe) t = t.Ke;
		if (verdict !== null) return verdict(e, t);
		if (typeof e.X === "function") prepareComputed(e);
		if (!e.X && e.T?.De === void 0 && !snapshotCaptureActive && (!unflushedStaged || e.ue === NOT_PENDING) && !(e.l & 2048) && true) {
			if (t) {
				if (laneStageHook) fresh = tracking && readsFresh(t, e);
				if (tracking) link(e, t);
				if (e.l & 256 && !(t.l & 16)) {
					if (frameRead(t, e)) return e.le;
				}
			}
			if (!t || e.ue === NOT_PENDING || t.l & 16) return e.le;
			if (e.ue === e.le && Object.is(e.ue, e.le) || (observeFlightHook && t.l & 32768 || laneStageHook && passLane?.folded) && stagedScreen(t, e)) return e.le;
			stagedRead(t);
			return e.ue;
		}
		let n = false;
		let o;
		if (t) {
			if (laneStageHook) fresh = tracking && readsFresh(t, e);
			if (tracking) {
				o = link(e, t);
				if (e.X) {
					pullComputed(e, t);
					if (observeFlightHook && (t.m & 4 ? t.l & 256 || flushTransaction : t.l & 1048576)) {
						if (t.i === 1 && e.l & 32768 && !(e.m & 5)) t.R |= REACTIVE_AHEAD;
						if ((e.l & 1619034112) === 32768 && !(t.l & 536870912)) {
							const n = resolveTx(t.l & 256 ? txOf(t) : flushTransaction), o = ext(e);
							if (o.Dt !== n) {
								o.Dt = n;
								recompute(e);
							}
						}
					}
					if (observeFlightHook && !t.i) t.R |= e.l & CONFIG_VERDICT & (e.m & 1 && (t.l & 128 || t.m & 4) ? t.l : -1);
				}
			}
			if (e.l & 256 && !(e.l & 2048) && !(t.l & 16)) {
				if (e.m & 4) joinPass(t, e);
				else n = frameRead(t, e);
			}
		}
		if (laneReadHook && e.l & 2048) {
			const n = laneReadHook(t, e);
			if (n !== NOT_PENDING) return n;
		}
		if (snapshotCaptureActive && t && t.l & 8) {
			const n = e.T?.De;
			if (n !== void 0 && !(e.m & 2)) {
				const o = n === NO_SNAPSHOT ? void 0 : n;
				if ((e.ue !== NOT_PENDING ? e.ue : e.le) !== o && (context !== refOwner || tracking)) t.R |= 256;
				return o;
			}
		}
		if (laneStageHook && e.m & 1 && !n && !(e.l & 2048) && !(e.m & 4)) {
			if (t !== null && t.l & 32768 && !(t.l & 16777216 && t.m & 4)) n = observeFlightHook(t, e);
			else if (passLane !== null && (!(t?.m & 4) || bornOfLaneRerun(t))) n = laneServedHook(t, e, true);
		}
		if (e.m & 1 && !n) {
			if (t) {
				if (!(t.l & 16 || refOwner !== 0 && !tracking) || e.m & 4) {
					if (observeFlightHook && servesStaged(t, e, e)) return e.ue;
					if (!tracking && e !== t) link(e, t);
					throw e.T?.U;
				}
			} else if (e.m & 4) throw e.T?.U;
		}
		if (e.X && e.m & 2) {
			if (o && e.ie < clock && !(e.R & 32)) {
				recompute(e);
				return read(e);
			}
			if (!n && e.l & 2097152) serve(e, t);
			throw e.T?.U;
		}
		if (n || !t) throwShown(e);
		const E = serve(e, n ? null : t);
		if (!t && typeof e.X === "function" && e.l & 32 && !(e.m & 1) && !e.o) {
			dormantNodes.add(e);
			schedule();
		}
		return E;
	}
	function bornOfLaneRerun(e) {
		const t = e._parent;
		return passLane._parent?.Pe !== passLane && t?.X && !(t.m & 4 | t.l & 8388608);
	}
	function throwShown(e) {
		if (e.T?.Te) throw e.T.Te;
	}
	function serve(e, t) {
		if (e.ue !== NOT_PENDING && e.m & 4 && (!t || t.l & 16)) {
			if (refOwner !== 0) {
				const t = creatorPass(context);
				if (t && e.l & 256 && bornInto(t, txOf(e))) return e.ue;
			}
			throw new NotReadyError(null);
		}
		const n = t && unflushedStaged ? unflushedValue(e) : NOT_PENDING;
		if (n !== NOT_PENDING) {
			markLateLinker(t);
			return n;
		}
		if (readerSeesCommitted(e, t) || observeFlightHook && t.l & 32768 && !(e.m & 4) && stagedScreen(t, e) && !throwShown(e)) return e.le;
		stagedRead(t, e);
		if (e.l & 2097152) throw e.ue;
		return e.ue;
	}
	function stagedRead(e, t) {
		if (!(t?.m & 4)) {
			if (laneServedHook && passLane !== null) laneServedHook(e, null);
			e.R |= REACTIVE_STAGED_READ;
			if (laneSeamsHook && (passLane !== null || e.i && e.l & 32768)) stagedReaders.push(e);
		}
	}
	function stagedScreen(e, t) {
		if (flushTransaction === null || bornInto(e, flushTransaction) || (t?.l & 2304) === 256 || observeFlightHook && holdStagingHook(e, t)) return false;
		if (laneStageHook && t && fresh && passLane && e.R >> 24 != 1) passLane.Gt = 1;
		staleReader(e, flushTransaction);
		return true;
	}
	function notePromotedWrite(e) {
		if (globalQueue.Y || e.l & 4194304) return;
		e.l |= CONFIG_PROMOTED;
		promotedWrites.push(e);
	}
	function captureWriteSnapshot(e, t) {
		if (e.l & 2 || e.X !== void 0 || e.T?.De !== void 0) return;
		takeSnapshot(e, t);
	}
	function takeSnapshot(e, t) {
		ext(e).De = t === void 0 ? NO_SNAPSHOT : t;
		e.l |= 512;
		snapshotSources.add(e);
	}
	var writeHook = null;
	function isSame(e, t, n) {
		if (e.ye === isEqual) return t === n;
		try {
			return e.ye && e.ye(t, n);
		} catch (t) {
			if (!(t instanceof NotReadyError)) return notifyStatus(e, 2, t), true;
		}
	}
	function setSignal(e, t) {
		if (writeHook !== null) writeHook(e);
		const n = e.ue === NOT_PENDING ? e.le : e.ue;
		if (typeof t === "function") t = t(n);
		if (laneWriteHook && e.l & 2048) return laneWriteHook(e, t);
		if (e.l & 256) joinFuture(txOf(e));
		const o = observeFlightHook ? e.ye !== isEqual : null;
		if (!(!!(e.m & 4) || !!e.T?.Te || (o === false ? n !== t : !isSame(e, n, t)))) return t;
		if (snapshotCaptureActive) captureWriteSnapshot(e, n);
		const s = e.ue !== NOT_PENDING;
		if (!s) queuePendingNode(e);
		else if (e.l & 256 && !globalQueue.Y) stashFlushed(e);
		e.ue = o && s && !(e.m & 4 || e.T?.Te) && isSame(e, e.le, t) ? e.le : t;
		if (context !== null) notePromotedWrite(e);
		if (e.X !== void 0) e.ie = clock;
		if (s && e.we === notifyEpoch) return t;
		insertSubs(e);
		schedule();
		return t;
	}
	function setMemo(e, t) {
		const n = e.l & 256 && !(e.R & 1024) && txOf(e) !== flushTransaction;
		if (n && typeof t === "function") {
			const n = t(e.le);
			t = () => n;
		}
		if (e.m & 2) {
			e.T.Te = e.T.U;
			notifyStatus(e, 0);
		}
		t = setSignal(e, t);
		e.l &= ~CONFIG_STAGED_ERROR;
		if (n) {
			e.R = e.R & -2 | 2;
			insertIntoHeap(e, dirtyQueue);
			schedule();
		} else if (e.ue !== NOT_PENDING) e.R |= REACTIVE_MANUAL_WRITE;
		return t;
	}
	function runWithOwner(e, t, n) {
		const o = context;
		const E = tracking;
		context = e;
		tracking = false;
		try {
			return n === void 0 ? t() : t(n);
		} finally {
			context = o;
			tracking = E;
		}
	}
	function staleValues(e, t = true) {
		try {
			return e();
		} finally {}
	}
	var signalHook = null;
	function effect$1(e, t, E, f) {
		const o = createEffectNode(e, t, E, !!f?.user ? 2 : 1, f);
		recompute(o, true);
		f?.defer ? applyStaged(o) : o.ue === NOT_PENDING && (o.T?.Re?.P || o.i === 2 || f?.schedule ? globalQueue.enqueue(o.i, runEffect.bind(null, o), o.T?.Re) : runEffect(o, 0));
	}
	function notifyEffectStatus() {
		const e = this.m;
		const t = this.T?.U;
		if (e & 2) {
			globalQueue.notify(this, 1, 0);
			if (this.i === 2) {
				if (this.m & 2) queueEffectRun(this);
				return;
			}
			escalate(this, unwrapStatusError(t));
		} else if (this.i === 2) {
			if (e & 1 && this.Ae && !t?.source?.T?.Ve) ext(this).fe = !(this.Ae = false);
		} else if (this.i === 1) globalQueue.notify(this, 3, e, t);
	}
	function escalate(e, t, E) {
		if (!globalQueue.notify(e, 2, 2)) {
			haltReactivity(t);
			throw t;
		}
	}
	function runEffect(e, t) {
		if (!e.Ae || e.R & 64) return;
		if (t && heldRunHook?.(e)) return;
		if (t && attachHook?.(e)) return;
		if (e.m & 2 && e.i === 2) {
			const t = unwrapStatusError(e.T?.U);
			e.ge = e.le;
			e.Ae = false;
			try {
				e.Je ? e.Je(t, () => {
					const t = e.ze;
					e.ze = void 0;
					t?.();
				}) : console.error(t);
			} catch (t) {
				escalate(e, t);
			}
			return;
		}
		const E = e.T?.U == null;
		const f = e.ze;
		e.ze = void 0;
		try {
			f?.();
			const t = e.qe(e.le, e.ge);
			e.ze = typeof t === "function" ? t : void 0;
		} catch (t) {
			ext(e).U = new StatusError(e, t);
			e.m |= 2;
			escalate(e, t);
		} finally {
			e.ge = e.le;
			e.Ae = false;
			if (E) trimStaleDeps(e);
		}
	}
	GlobalQueue.q = runEffect;
	function trackedEffect(e, t) {
		let E = false, f;
		const run = () => {
			if (!u.Ae || u.R & 64) return;
			if (heldRunHook?.(u)) return;
			const e = notifyEpoch;
			E = false;
			try {
				u.Ae = false;
				recompute(u);
			} finally {}
			for (let t = u.C; t !== null; t = t.G) {
				const o = t.S;
				if (o.ue !== NOT_PENDING && !(o.l & 2048) && (o.ue !== o.le || !Object.is(o.ue, o.le))) {
					if (o.l & 256) {
						if (!E) {
							E = true;
							txOf(o).rn[1].push(f || (f = () => {
								if (E) {
									u.Ae = true;
									run();
								}
							}));
						}
					} else if (o.we <= e || o.X) {
						enqueueSub(u);
						schedule();
						break;
					}
				}
			}
		};
		const u = computed(() => {
			const t = u.ze;
			u.ze = void 0;
			t?.();
			const E = staleValues(e);
			u.ze = typeof E === "function" ? E : void 0;
		}, {
			...t,
			lazy: true
		});
		u.ze = void 0;
		u.l = u.l & -33 | 16;
		u.Ae = true;
		u.i = 3;
		u.Z = run;
		enqueueSub(u);
		schedule();
	}
	setEffectStatusNotify(notifyEffectStatus);
	var $TRACK = Symbol(0);
	var $PROXY = Symbol(0);
	function onCleanup(e) {
		return cleanup(e);
	}
	function accessor(e) {
		const t = read.bind(null, e);
		t[$REFRESH] = e;
		return t;
	}
	function createSignal$1(e, t) {
		if (typeof e === "function") {
			const r = computed(e, t);
			r.l &= -33;
			return [accessor(r), setMemo.bind(null, r)];
		}
		const r = signal(e, t);
		if (signalHook !== null) signalHook(r);
		return [accessor(r), setSignal.bind(null, r)];
	}
	function createMemo$1(e, t) {
		return accessor(computed(e, t));
	}
	function createEffect$1(e, t, r) {
		effect$1(e, t.effect || t, t.error, {
			user: true,
			...r
		});
	}
	function createRenderEffect$1(e, t, r) {
		effect$1(e, t, void 0, r);
	}
	function onSettled(e) {
		const t = getOwner();
		t && !(t.l & 16) ? trackedEffect(() => untrack(e), void 0) : globalQueue.enqueue(2, function fire() {
			if (dirtyQueue.Et >= dirtyQueue.Fe) return globalQueue.enqueue(2, fire);
			e();
		});
	}
	function mapArray(t, e, i) {
		const s = typeof i?.keyed === "function" ? i.keyed : void 0;
		const n = e.length > 1;
		const r = e;
		const o = {
			H: createOwner(),
			it: 0,
			st: t,
			ot: [],
			ft: r,
			ht: [],
			ln: [],
			Xe: s,
			ct: s || i?.keyed === false ? [] : void 0,
			lt: n && i?.keyed !== false ? [] : void 0,
			ut: i?.keyed === false,
			L: i?.fallback
		};
		const h = computed(updateKeyedMap.bind(o), void 0);
		h.l &= -33;
		return accessor(h);
	}
	var pureOptions = { ownedWrite: true };
	function trySmallMove(t, e, i, s) {
		const n = t.ot;
		const r = t.it - 1;
		const o = [];
		const h = [];
		const f = [];
		let c = 256;
		let a = s;
		let u = s;
		while (a <= r && u <= i - 1) {
			const t = n[a];
			const s = e[u];
			if (t === s) {
				const t = a;
				do
					u++;
				while (++a <= r && u < i && n[a] === e[u]);
				f.push(t, u - a + t, a - t);
				continue;
			}
			let l = -1;
			let w = Math.min(32 - o.length, r - a, c);
			for (let t = 1; t <= w; t++) if (n[a + t] === s) {
				l = t;
				break;
			}
			c -= l === -1 ? w : l;
			let d = -1;
			w = Math.min(32 - h.length, i - 1 - u, c);
			for (let i = 1; i <= w; i++) if (e[u + i] === t) {
				d = i;
				break;
			}
			c -= d === -1 ? w : d;
			if (l !== -1 && (d === -1 || l <= d)) {
				while (l-- > 0) o.push(a++);
				continue;
			}
			if (d !== -1) {
				while (d-- > 0) h.push(u++);
				continue;
			}
			if (c <= 0 || o.length === 32 || h.length === 32) return false;
			o.push(a++);
			h.push(u++);
		}
		for (; a <= r; a++) {
			if (o.length === 32) return false;
			o.push(a);
		}
		for (; u <= i - 1; u++) {
			if (h.length === 32) return false;
			h.push(u);
		}
		return commitSmallMove(t, e, i, s, o, h, f);
	}
	function commitSmallMove(t, e, i, s, n, r, o) {
		const h = t.ot;
		let f;
		let c;
		let a;
		if (r.length !== 0) {
			a = new Array(n.length);
			for (c = 0; c < r.length; c++) {
				let t = -1;
				for (f = 0; f < n.length; f++) if (!a[f] && h[n[f]] === e[r[c]]) {
					t = f;
					break;
				}
				if (t === -1) return false;
				a[t] = true;
				r[c] = r[c] << 6 | t;
			}
		}
		for (f = 0; f < n.length; f++) {
			const t = h[n[f]];
			if (t === void 0) return false;
			for (c = s - 1; (c = h.indexOf(t, c + 1)) !== -1;) if (!n.includes(c)) return false;
		}
		const u = t.ht;
		const l = t.ln;
		const w = u.slice(0, i);
		const d = l.slice(0, i);
		for (let t = 0; t < o.length; t += 3) {
			const e = o[t];
			const i = o[t + 1];
			if (e !== i) for (let s = 0; s < o[t + 2]; s++) {
				w[i + s] = u[e + s];
				d[i + s] = l[e + s];
			}
		}
		for (c = 0; c < r.length; c++) {
			const t = r[c] >> 6;
			const e = n[r[c] & 63];
			w[t] = u[e];
			d[t] = l[e];
		}
		t.ht = w;
		t.ln = d;
		t.it = i;
		t.ot = e;
		for (f = 0; f < n.length; f++) if (a === void 0 || !a[f]) l[n[f]].dispose();
		return true;
	}
	function stageRemoval(t, e, i, s, n, r, o, h, f) {
		const c = t.Xe;
		const a = t.ot;
		const u = t.ln;
		const l = [];
		let w = i;
		for (let d = i; d <= n; w++, d++) {
			const n = c ? c(e[d]) : e[d];
			while (w <= s && (c ? c(a[w]) : a[w]) !== n) l.push(u[w++]);
			if (w > s) {
				o.fill(void 0);
				return null;
			}
			r[d] = t.ht[w];
			o[d - i] = u[w];
			if (h) h[d - i] = t.ct[w];
			if (f) f[d - i] = t.lt[w];
		}
		for (; w <= s; w++) l.push(u[w]);
		return l;
	}
	function commitWindow(t, e, i, s, n, r, o, h, f) {
		const c = t.ln;
		const a = t.ct;
		const u = t.lt;
		const l = t.it;
		const w = i - l;
		let d, p;
		if (w > 0) {
			c.length = i;
			if (a) a.length = i;
			if (u) u.length = i;
			for (d = l - 1, p = i - 1; d > n; d--, p--) {
				c[p] = c[d];
				if (a) a[p] = a[d];
				if (u) u[p] = u[d];
			}
		} else if (w < 0) {
			for (d = n + 1, p = r + 1; d < l; d++, p++) {
				c[p] = c[d];
				if (a) a[p] = a[d];
				if (u) u[p] = u[d];
			}
			c.length = i;
			if (a) a.length = i;
			if (u) u.length = i;
		}
		for (p = s; p <= r; p++) {
			c[p] = o[p - s];
			if (a) writeRow(a[p] = h[p - s], e[p]);
			if (u) setSignal(u[p] = f[p - s], p);
		}
		for (p = r + 1; p < i; p++) {
			if (a) writeRow(a[p], e[p]);
			if (u && w !== 0) setSignal(u[p], p);
		}
	}
	var writeRow = (t, e) => t.le === e && t.ue === NOT_PENDING || setSignal(t, e);
	function updateKeyedMap() {
		this.H.Ke = getOwner();
		let t = this.st() || [];
		t[$TRACK];
		const e = t.length;
		runWithOwner(this.H, updateKeyedRows.bind(this, t, e));
		return this.ht;
	}
	function updateKeyedRows(t, e) {
		const i = t.slice(0);
		let s, n, r, o, h, f = this.ct ? this.ut ? () => {
			o[r] = signal(i[n], pureOptions);
			return this.ft(accessor(o[r]), n);
		} : () => {
			o[r] = signal(i[n], pureOptions);
			h && (h[r] = signal(n, pureOptions));
			return this.ft(accessor(o[r]), h ? accessor(h[r]) : void 0);
		} : this.lt ? () => {
			const t = i[n];
			h[r] = signal(n, pureOptions);
			return this.ft(t, accessor(h[r]));
		} : () => {
			const t = i[n];
			return this.ft(t);
		};
		if (e === 0) {
			if (this.it !== 0) {
				this.H.dispose(false);
				this.ln = [];
				this.ot = [];
				this.ht = [];
				this.it = 0;
				this.ct && (this.ct = []);
				this.lt && (this.lt = []);
			}
			if (this.L && !this.ht.length) {
				this.ln[0]?.dispose();
				this.ht[0] = runWithOwner(this.ln[0] = createOwner(), this.L);
			}
		} else if (this.it === 0) {
			const t = new Array(e);
			const c = new Array(e);
			o = this.ct && new Array(e);
			h = this.lt && new Array(e);
			try {
				for (n = 0; n < e; n++) {
					r = n;
					t[n] = runWithOwner(c[n] = createOwner(), f);
				}
			} catch (t) {
				for (s = 0; s <= n; s++) c[s]?.dispose();
				throw t;
			}
			if (this.ln[0]) this.ln[0].dispose();
			this.ht = t;
			this.ln = c;
			o && (this.ct = o);
			h && (this.lt = h);
			this.ot = i;
			this.it = e;
		} else {
			let t, c, a, u, l, w, d, p, m;
			for (t = 0, c = Math.min(this.it, e); t < c && (this.ot[t] === i[t] || this.ct && compare(this.Xe, this.ot[t], i[t])); t++) if (this.ct) writeRow(this.ct[t], i[t]);
			for (c = this.it - 1, a = e - 1; c >= t && a >= t && (this.ot[c] === i[a] || this.ct && compare(this.Xe, this.ot[c], i[a])); c--, a--);
			if (t === e && this.it === e) {
				this.ot = i;
				return;
			}
			if (e <= this.it && c - t > 64 && this.ct === void 0 && this.lt === void 0) {
				const s = t + (a - t >> 1);
				const n = i[s];
				const r = Math.min(c, s + 32);
				let o = Math.max(t, s - 32);
				while (o <= r && this.ot[o] !== n) o++;
				if (o <= r && trySmallMove(this, i, e, t)) return;
			}
			const _ = e - this.it;
			const y = a - t + 1;
			const A = new Array(e);
			const g = new Array(y);
			o = this.ct ? new Array(y) : void 0;
			h = this.lt ? new Array(y) : void 0;
			const R = _ < 0 ? stageRemoval(this, i, t, c, a, A, g, o, h) : null;
			if (R !== null) {
				if (R.length !== 0) p = R;
			} else {
				w = new Map();
				d = new Array(y);
				for (n = a; n >= t; n--) {
					u = i[n];
					l = this.Xe ? this.Xe(u) : u;
					s = w.get(l);
					d[n - t] = s === void 0 ? -1 : s;
					w.set(l, n);
				}
				for (s = t; s <= c; s++) {
					u = this.ot[s];
					l = this.Xe ? this.Xe(u) : u;
					n = w.get(l);
					if (n !== void 0 && n !== -1) {
						A[n] = this.ht[s];
						g[n - t] = this.ln[s];
						o && (o[n - t] = this.ct[s]);
						h && (h[n - t] = this.lt[s]);
						n = d[n - t];
						w.set(l, n);
					} else (p ?? (p = [])).push(this.ln[s]);
				}
				try {
					for (n = t; n <= a; n++) {
						if (g[n - t] !== void 0) continue;
						(m ?? (m = [])).push(g[n - t] = createOwner());
						r = n - t;
						A[n] = runWithOwner(g[n - t], f);
					}
				} catch (t) {
					if (m) for (s = 0; s < m.length; s++) m[s].dispose();
					throw t;
				}
			}
			for (s = 0; s < t; s++) A[s] = this.ht[s];
			for (n = a + 1; n < e; n++) A[n] = this.ht[n - _];
			commitWindow(this, i, e, t, c, a, g, o, h);
			this.ht = A;
			this.it = e;
			this.ot = i;
			if (p) for (s = 0; s < p.length; s++) p[s].dispose();
		}
	}
	function compare(t, e, i) {
		return t ? t(e) === t(i) : true;
	}
	function flatten(r, t) {
		if (typeof r === "function" && !r.length) {
			if (t?.doNotUnwrap) return r;
			do
				r = r();
			while (typeof r === "function" && !r.length);
		}
		if (t?.skipNonRendered && (r == null || r === true || r === false || r === "")) return;
		if (Array.isArray(r)) {
			let e = [];
			if (flattenArray(r, e, t)) return () => {
				let r = [];
				flattenArray(e, r, {
					...t,
					doNotUnwrap: false
				});
				return r;
			};
			return e;
		}
		return r;
	}
	function flattenArray(r, t = [], e) {
		let o = null;
		let f = false;
		for (let n = 0; n < r.length; n++) try {
			let o = r[n];
			if (typeof o === "function" && !o.length) {
				if (e?.doNotUnwrap) {
					t.push(o);
					f = true;
					continue;
				}
				do
					o = o();
				while (typeof o === "function" && !o.length);
			}
			if (Array.isArray(o)) f = flattenArray(o, t, e) || f;
			else if (e?.skipNonRendered && (o == null || o === true || o === false || o === "")) {} else t.push(o);
		} catch (r) {
			if (!(r instanceof NotReadyError)) throw r;
			o = r;
		}
		if (o) throw o;
		return f;
	}
	var IS_DEV = false;
	var sharedConfig$1 = {
		hydrating: false,
		registry: void 0,
		done: false
	};
	var createMemo = (...args) => {
		return createMemo$1(...args);
	};
	var createSignal = createSignal$1;
	var createRoot = createRoot$1;
	var createRenderEffect = createRenderEffect$1;
	var createEffect = (...args) => createEffect$1(...args);
	function createComponent(Comp, props, name, loc) {
		return untrack(() => Comp(props || {}));
	}
	var narrowedError = (name) => {
		throw `Stale read from <${name}>.`;
	};
	function For(props) {
		const options = "fallback" in props ? {
			keyed: props.keyed,
			fallback: () => props.fallback
		} : { keyed: props.keyed };
		return mapArray(() => props.each, props.children, options);
	}
	function Show(props) {
		const keyed = props.keyed;
		const conditionValue = createMemo$1(() => props.when, void 0);
		const condition = keyed ? conditionValue : createMemo$1(conditionValue, {
			equals: (a, b) => !a === !b,
			sync: true
		});
		return createMemo$1(() => {
			const c = condition();
			if (c) {
				const child = props.children;
				return typeof child === "function" && child.length > 0 ? keyed ? untrack(() => child(c), IS_DEV) : untrack(() => child(() => {
					condition() || narrowedError("Show");
					return conditionValue();
				}), IS_DEV) : child;
			}
			return props.fallback;
		}, { sync: true });
	}
	var heldRead = heldRead$1;
	var sharedConfig = sharedConfig$1;
	var $$SLOT = Symbol("slot");
	var $$INDEX = Symbol("index");
	var transparentOptions = {
		transparent: true,
		sync: true
	};
	var syncOptions = { sync: true };
	function effect(fn, effectFn, options) {
		createRenderEffect(fn, effectFn, options ? {
			sync: true,
			...options,
			transparent: !options.scope
		} : transparentOptions);
	}
	function memo(fn) {
		return getOwner() ? createMemo(() => fn(), syncOptions) : fn;
	}
	function reconcileArrays(parentNode, a, b, marker) {
		let bLength = b.length, aEnd = a.length, bEnd = bLength, aStart = 0, bStart = 0, stamped, after, index, anchor;
		while (aStart < aEnd && a[aStart] === b[bStart]) {
			aStart++;
			bStart++;
		}
		if (aStart === aEnd && bStart === bEnd) return;
		const mv = parentNode.moveBefore && parentNode.isConnected;
		const slot = marker || parentNode;
		const insert = (n, ref) => {
			mv && n.isConnected ? parentNode.moveBefore(n, ref) : parentNode.insertBefore(n, ref);
			if (marker || n[$$SLOT]) n[$$SLOT] = slot;
		};
		if (!aEnd) {
			for (const n of b) insert(n, marker);
			return;
		}
		const isLive = (n) => n && n.parentNode === parentNode && (!(n = n[$$SLOT]) || n === slot);
		const ref = (k) => {
			while (k < bLength && !isLive(b[k])) k++;
			return b[k] || (after && after.parentNode !== parentNode ? marker || null : after);
		};
		after = isLive(anchor = a[aEnd - 1]) ? anchor.nextSibling : marker || null;
		while (aStart < aEnd || bStart < bEnd) {
			if (a[aStart] === b[bStart]) {
				aStart++;
				bStart++;
				continue;
			}
			while (aEnd > aStart && bEnd > bStart && a[aEnd - 1] === b[bEnd - 1]) {
				aEnd--;
				bEnd--;
			}
			if (aEnd === aStart) {
				anchor = ref(bEnd);
				while (bStart < bEnd) insert(b[bStart++], anchor);
			} else if (!isLive(anchor = a[aStart])) aStart++;
			else if (b[bStart] === a[aEnd - 1] && (anchor === b[bEnd - 1] || !stamped && anchor === b[bStart + 1] && a[aStart + 1] === b[bStart + 2])) do {
				insert(a[--aEnd], anchor);
				bStart++;
			} while (aStart < aEnd - 1 && bStart < bEnd && anchor === b[bEnd - 1] && b[bStart] === a[aEnd - 1]);
			else if (bStart < bEnd && anchor === b[bEnd - 1] && a[aStart + 1] !== b[bEnd - 2] && isLive(b[bStart]) && isLive(a[aEnd - 1])) {
				insert(anchor, ref(bEnd));
				aStart++;
				bEnd--;
			} else {
				if (!stamped) {
					stamped = 1;
					for (index = bStart; index < bEnd;) b[index][$$INDEX] = index++;
				}
				if ((index = anchor[$$INDEX]) >= 0 && b[index] === anchor) {
					if (bStart < index && index < bEnd) {
						let i = aStart, sequence = 1;
						while (++i < aEnd && i < bEnd && a[i] === b[index + sequence]) sequence++;
						if (sequence > index - bStart) while (bStart < index) insert(b[bStart++], anchor);
						else {
							const newNode = b[bStart++];
							aStart++;
							mv ? insert(newNode, anchor) : parentNode.replaceChild(newNode, anchor);
							if (marker || newNode[$$SLOT]) newNode[$$SLOT] = slot;
						}
					} else aStart++;
				} else {
					anchor.remove();
					aStart++;
				}
			}
		}
	}
	var EVENT_KEY = "_$$";
	var $$EVENT_OWNER = "_$SOLID_EVENT_OWNER";
	var $$EVENT_TUPLE = Symbol();
	var hasOwn = Object.prototype.hasOwnProperty;
	var INNER_OWNED = {};
	var delegatedEvents = new Set();
	var delegatedContainers = new Map();
	function render(code, element, init, options = {}) {
		let disposer;
		registerDelegatedRoot(element);
		try {
			createRoot((dispose) => {
				disposer = dispose;
				if (options.onError) getOwner()[ROOT_ERROR_HOOK] = options.onError;
				const tree = code();
				if (element === document) effect(() => flatten(tree), () => {});
				else insert(element, () => tree, element.firstChild ? null : void 0, init, {
					...options.insertOptions,
					schedule: true
				});
			}, { id: options.renderId });
			flush();
		} catch (err) {
			if (disposer) disposer();
			unregisterDelegatedRoot(element);
			throw err;
		}
		return () => {
			disposer();
			unregisterDelegatedRoot(element);
			element.textContent = "";
		};
	}
	function create(html, bypassGuard, flag) {
		const t = document.createElement("template");
		t.innerHTML = html;
		const node = t.content.firstChild;
		return flag === 2 ? node.firstChild : node;
	}
	function template(html, flag) {
		let node;
		const fn = (bypassGuard) => (node || (node = create(html, bypassGuard, flag)), flag === 1 ? document.importNode(node, true) : node.cloneNode(true));
		return fn;
	}
	function delegateEvents(eventNames) {
		for (const name of eventNames) if (!delegatedEvents.has(name)) {
			delegatedEvents.add(name);
			delegatedContainers.forEach((state, container) => attachDelegatedEvent(name, container, state));
		}
	}
	function registerDelegatedRoot(root) {
		registerDelegatedContainer(root, root);
	}
	function unregisterDelegatedRoot(root) {
		unregisterDelegatedContainer(root, root);
	}
	function registerDelegatedContainer(container, owner = container) {
		if (!container || !owner) return;
		let state = delegatedContainers.get(container);
		if (!state) delegatedContainers.set(container, state = {
			owners: new Map(),
			handlers: new Map()
		});
		state.owners.set(owner, (state.owners.get(owner) || 0) + 1);
		delegatedEvents.forEach((name) => attachDelegatedEvent(name, container, state));
	}
	function unregisterDelegatedContainer(container, owner = container) {
		const state = delegatedContainers.get(container);
		if (!state) return;
		const count = state.owners.get(owner);
		if (count > 1) state.owners.set(owner, count - 1);
		else state.owners.delete(owner);
		if (state.owners.size) return;
		state.handlers.forEach((handler, name) => {
			container.removeEventListener(name, resetDelegatedEvent, true);
			container.removeEventListener(name, handler);
		});
		delegatedContainers.delete(container);
	}
	function resetDelegatedEvent(e) {
		delete e[$$EVENT_OWNER];
	}
	function attachDelegatedEvent(name, container, state) {
		if (state.handlers.has(name)) return;
		const handler = (e) => eventHandler(e, container, state);
		state.handlers.set(name, handler);
		container.addEventListener(name, resetDelegatedEvent, true);
		container.addEventListener(name, handler);
	}
	var parentOf$1 = (node) => node._$host || node.parentNode || node.host;
	function findOwner(node, state) {
		let distance = 0;
		while (node) {
			if (state.owners.has(node)) return {
				owner: node,
				distance
			};
			distance++;
			node = parentOf$1(node);
		}
	}
	var claimHandlers = null;
	var claimAttributeSets = [];
	function runClaimHandlers(handlers, node) {
		for (let i = 0; i < handlers.length; i++) handlers[i](node);
	}
	function reclaimAttribute(node, name) {
		if (claimHandlers !== null && node._$claimed && claimAttributeSets.some((set) => set.includes(name.slice(name.indexOf(":") + 1)))) runClaimHandlers(claimHandlers, node);
	}
	function setAttribute(node, name, value) {
		if (isHydrating(node)) return;
		const selectMultiple = name === "multiple" && node.localName === "select";
		if (value == null || value === false) node.removeAttribute(name);
		else {
			node.setAttribute(name, value === true ? "" : value);
			if (selectMultiple && !node._$multiple) {
				const options = node.options;
				for (let i = 0; i < options.length; i++) if (options[i].defaultSelected) options[i].selected = true;
			}
		}
		if (selectMultiple) node._$multiple = true;
		reclaimAttribute(node, name);
	}
	function className(node, value, prev) {
		if (typeof value === "number") value = "" + value;
		if (typeof prev === "number") prev = "" + prev;
		if (isHydrating(node)) {
			node._$classes = value && typeof value === "object" ? classListToObject(value) : void 0;
			return;
		}
		if (value == null || value === false) {
			if (prev || node._$classes) {
				node.removeAttribute("class");
				node._$classes = void 0;
			}
			return;
		}
		if (typeof value === "string") {
			if (node._$classes) node._$classes = void 0;
			value !== prev && node.setAttribute("class", value);
			return;
		}
		let applied;
		if (typeof prev === "string") {
			applied = {};
			node.removeAttribute("class");
		} else applied = node._$classes || classListToObject(prev || {});
		value = classListToObject(value);
		const classKeys = Object.keys(value);
		const prevKeys = Object.keys(applied);
		let i, len;
		for (i = 0, len = prevKeys.length; i < len; i++) {
			const key = prevKeys[i];
			if (!key || key === "undefined" || hasOwn.call(value, key)) continue;
			node.classList.remove(key);
		}
		for (i = 0, len = classKeys.length; i < len; i++) {
			const key = classKeys[i], classValue = !!value[key];
			if (!key || key === "undefined" || applied[key] === classValue || !classValue) continue;
			node.classList.add(key);
		}
		node._$classes = value;
	}
	function addEvent(node, name, handler, delegate) {
		if (delegate) {
			const key = EVENT_KEY + name;
			let data;
			if (Array.isArray(handler)) {
				data = handler[1];
				node[key] = handler[0];
			} else node[key] = handler;
			node[`${key}Data`] = data;
			return;
		}
		if (Array.isArray(handler)) {
			const handlerFn = handler[0];
			const listener = (e) => handlerFn.call(node, handler[1], e);
			listener[$$EVENT_TUPLE] = handler;
			node.addEventListener(name, listener);
			return listener;
		}
		node.addEventListener(name, handler, typeof handler !== "function" && handler);
		return handler;
	}
	function style(node, value, prev) {
		if (isHydrating(node)) return;
		if (!value) {
			if (prev || node._$styles) {
				setAttribute(node, "style");
				node._$styles = void 0;
			}
			return;
		}
		const nodeStyle = node.style;
		if (typeof value === "string") {
			node._$styles = void 0;
			return nodeStyle.cssText = value;
		}
		if (typeof prev === "string") {
			nodeStyle.cssText = "";
			prev = void 0;
		}
		let applied = node._$styles;
		if (!applied) applied = node._$styles = prev ? { ...prev } : {};
		let v, s;
		for (s in applied) if (!hasOwn.call(value, s) || value[s] == null) {
			nodeStyle.removeProperty(s);
			delete applied[s];
		}
		for (s in value) {
			if (!hasOwn.call(value, s)) continue;
			v = value[s];
			if (v != null && v !== applied[s]) {
				nodeStyle.setProperty(s, v);
				applied[s] = v;
			}
		}
	}
	function readShallow(value) {
		if (value === null || typeof value !== "object") return value;
		if (Array.isArray(value)) return value.map(readShallow);
		if (value[$PROXY] !== value) return value;
		const keys = Reflect.ownKeys(value);
		const out = {};
		for (let i = 0; i < keys.length; i++) {
			const k = keys[i];
			if (typeof k === "string") out[k] = value[k];
		}
		return out;
	}
	function setStyleProperty(node, name, value) {
		if (isHydrating(node)) return;
		value != null ? node.style.setProperty(name, value) : node.style.removeProperty(name);
	}
	function applyRef(r, element) {
		Array.isArray(r) ? r.flat(Infinity).forEach((f) => f && f(element)) : r(element);
	}
	function ref(fn, element) {
		const resolved = untrack(fn);
		if (resolved === void 0) return;
		runRefCallback(() => applyRef(resolved, element));
	}
	var SCOPE_OPTIONS = { scope: true };
	var hydrationRt = null;
	var hostRt = null;
	function insert(parent, accessor, marker, current, options) {
		const multi = marker !== void 0;
		if (multi && !current) current = [];
		if (hydrationRt !== null) current = hydrationRt.claimInitial(parent, multi, current);
		if (typeof accessor !== "function") {
			accessor = normalize$1(accessor, current, multi, true);
			if (typeof accessor !== "function") {
				insertExpression(parent, accessor, current, marker);
				hostRt !== null && options && options.host && hostRt(accessor, options.host);
				return;
			}
		}
		if (multi && current.length === 0) {
			const placeholder = document.createTextNode("");
			parent.insertBefore(placeholder, marker);
			current = [placeholder];
		}
		let ran = false;
		effect(() => {
			if (hydrationRt !== null) current = hydrationRt.reclaimRegion(current, parent, marker);
			const value = normalize$1(accessor(), current, multi, true);
			const again = ran;
			ran = true;
			if (typeof value !== "function") return value;
			effect(() => (hydrationRt !== null && (current = hydrationRt.reclaimRegion(current, parent, marker)), normalize$1(value, current, multi)), (inner) => {
				current = insertExpression(parent, inner, current, marker);
				hostRt !== null && options && options.host && hostRt(current, options.host);
			}, again && !(options && options.schedule) ? {
				...options,
				schedule: true
			} : options);
			return INNER_OWNED;
		}, (value) => {
			if (value === INNER_OWNED) return;
			current = insertExpression(parent, value, current, marker);
			hostRt !== null && options && options.host && hostRt(current, options.host);
		}, accessor.$s ? options ? {
			...options,
			scope: true
		} : SCOPE_OPTIONS : options);
	}
	function isHydrating(node) {
		if (!sharedConfig.hydrating) return false;
		if (sharedConfig.isClaiming && !sharedConfig.isClaiming()) return false;
		if (!node || node.isConnected) return true;
		return serverComponentClaims !== null && serverComponentClaims.claimed(node);
	}
	var serverComponentClaims = null;
	function classListToObject(classList) {
		if (Array.isArray(classList)) {
			const result = {};
			flattenClassList(classList, result);
			classList = result;
		}
		if (classList && typeof classList === "object") {
			const result = {}, keys = Object.keys(classList);
			for (let i = 0, len = keys.length; i < len; i++) {
				const key = keys[i];
				if (!classList[key]) continue;
				const classNames = key.trim().split(/\s+/);
				for (let j = 0, nameLen = classNames.length; j < nameLen; j++) classNames[j] && (result[classNames[j]] = true);
			}
			return result;
		}
		return classList;
	}
	function flattenClassList(list, result) {
		for (let i = 0, len = list.length; i < len; i++) {
			const item = list[i];
			if (Array.isArray(item)) flattenClassList(item, result);
			else if (typeof item === "object" && item != null) Object.assign(result, item);
			else if (typeof item !== "boolean" && (item || item === 0)) result[item] = true;
		}
	}
	function eventHandler(e, container, state) {
		if (hydrationRt !== null && hydrationRt.dedupEvent(e)) return;
		const prev = e[$$EVENT_OWNER];
		let resumeNode;
		if (prev) {
			if (prev === true || prev === container || !container.contains(prev)) return;
			resumeNode = prev;
		}
		const owner = state.owners.size === 1 && state.owners.has(container) ? container : findOwner(e.target, state)?.owner;
		if (!owner) return;
		if (owner === resumeNode) return;
		e[$$EVENT_OWNER] = owner;
		let node = resumeNode || e.target;
		const key = EVENT_KEY + e.type;
		const define = (name, value) => Object.defineProperty(e, name, {
			configurable: true,
			value
		});
		const handleNode = () => {
			const handler = node[key];
			if (handler && !node.disabled) {
				define("currentTarget", node);
				const data = node[`${key}Data`];
				data !== void 0 ? handler.call(node, data, e) : typeof handler === "function" ? handler.call(node, e) : handler.handleEvent(e);
				if (e.cancelBubble) return;
			}
			node.host && typeof node.host !== "string" && !node.host._$host && node.contains(e.target) && define("target", node.host);
			return true;
		};
		const atOwner = () => node === owner || node.parentNode === owner;
		const walkUpTree = () => {
			while (node && handleNode() && !atOwner()) node = parentOf$1(node);
		};
		if (resumeNode) {
			if (resumeNode === e.target) node = parentOf$1(resumeNode);
			if (node && node !== owner) walkUpTree();
		} else if (e.composedPath) {
			const path = e.composedPath();
			if (path.length) {
				define("target", path[0]);
				for (let i = 0; i < path.length; i++) {
					node = path[i];
					if (!handleNode()) break;
					if (node._$host) {
						node = node._$host;
						walkUpTree();
						break;
					}
					if (atOwner()) break;
				}
			} else walkUpTree();
		} else walkUpTree();
		delete e.target;
		delete e.currentTarget;
	}
	function insertExpression(parent, value, current, marker) {
		if (hydrationRt !== null && isHydrating(parent)) {
			if (value && value !== current) {
				const arr = Array.isArray(value);
				for (const n of arr ? value : [value]) if (n && n.nodeType) {
					if (!isHydrating(n)) return current;
				} else if (arr && (typeof n === "string" || typeof n === "number")) return current;
				if (arr && Array.isArray(current) && value.length < current.length) {
					let next = 0;
					for (const node of value) {
						const index = current.indexOf(node, next);
						if (index === -1) return value;
						next = index + 1;
					}
					return current;
				}
			}
			return value;
		}
		if (value === current) return value;
		if (hydrationRt !== null && sharedConfig.hydrating && value && value.length !== 0) {
			const tracked = [].concat(current ?? []);
			const items = [].concat(value);
			if (items.every((n) => (n === tracked[0] && tracked.shift(), n?.parentNode === parent))) {
				if (!tracked.length) return value;
				let i = 0, held;
				if ([].concat(current).every((n) => n === items[i] ? ++i : n.nodeType !== 1 || (held = sharedConfig.registry?.get(n.getAttribute("_hk")) === n)) && held && i === items.length) return current;
			}
		}
		const t = typeof value;
		if (t === "string" || t === "number") {
			const tc = typeof current;
			if (tc === "string" || tc === "number") parent.firstChild.data = value;
			else if (ownsAllChildren(parent, current)) parent.textContent = value;
			else {
				removeOwnedChildren(parent, current);
				parent.insertBefore(document.createTextNode(value), parent.firstChild);
			}
		} else if (value === void 0) cleanChildren(parent, current, marker);
		else if (value.nodeType) {
			if (Array.isArray(current)) cleanChildren(parent, current, marker ?? null, value);
			else if (current != null && current.nodeType) current.parentNode === parent ? parent.replaceChild(value, current) : parent.appendChild(value);
			else if (current != null && parent.firstChild) parent.replaceChild(value, parent.firstChild);
			else parent.appendChild(value);
			if (marker || value[$$SLOT]) value[$$SLOT] = marker || parent;
		} else if (Array.isArray(value)) {
			const currentArray = Array.isArray(current);
			for (let i = 0, len = value.length; i < len; i++) {
				const item = value[i], t = typeof item;
				if (t === "string" || t === "number") {
					const prev = currentArray ? current[i] : void 0;
					if (prev && prev.nodeType === 3) {
						const last = prev._$d;
						if (last !== item && (last !== void 0 || prev.data !== "" + item)) prev.data = prev._$d = item;
						value[i] = prev;
					} else value[i] = document.createTextNode(item);
				}
			}
			if (value.length === 0) cleanChildren(parent, current, marker);
			else if (currentArray) reconcileArrays(parent, current, value, marker);
			else {
				if (current != null) cleanChildren(parent, current);
				reconcileArrays(parent, [], value);
			}
		}
		return value;
	}
	function normalize$1(value, current, multi, doNotUnwrap) {
		value = flatten(value, {
			skipNonRendered: true,
			doNotUnwrap
		});
		if (doNotUnwrap && typeof value === "function") return value;
		if (multi && !Array.isArray(value)) value = [value != null ? value : ""];
		if (hydrationRt !== null && sharedConfig.hydrating && Array.isArray(value)) for (let i = 0, len = value.length; i < len; i++) {
			const item = value[i], prev = current && current[i], t = typeof item;
			if ((t === "string" || t === "number") && prev && prev.nodeType === 3 && isHydrating(prev)) value[i] = prev;
		}
		return value;
	}
	function ownsAllChildren(parent, current) {
		if (current == null) return true;
		if (Array.isArray(current)) return current.length ? parent.firstChild === current[0] && parent.lastChild === current[current.length - 1] : parent.firstChild === null;
		if (current === "") return parent.firstChild === null;
		if (current.nodeType) return parent.firstChild === current && parent.lastChild === current;
		const first = parent.firstChild;
		return first !== null && first.nodeType === 3 && parent.lastChild === first;
	}
	function removeOwnedChildren(parent, current) {
		if (Array.isArray(current)) for (let i = 0; i < current.length; i++) {
			const el = current[i];
			if (el.parentNode === parent) el.remove();
		}
		else if (current.nodeType) {
			if (current.parentNode === parent) current.remove();
		} else {
			const first = parent.firstChild;
			if (first && first.nodeType === 3) first.remove();
		}
	}
	function cleanChildren(parent, current, marker, replacement) {
		if (marker === void 0) {
			if (ownsAllChildren(parent, current)) return parent.textContent = "";
			return removeOwnedChildren(parent, current);
		}
		if (current.length) {
			let inserted = false;
			for (let i = current.length - 1; i >= 0; i--) {
				const el = current[i];
				if (replacement !== el) {
					const tag = el[$$SLOT];
					const owns = el.parentNode === parent && (!tag || tag === (marker || parent));
					if (replacement && !inserted && !i) owns ? parent.replaceChild(replacement, el) : parent.insertBefore(replacement, marker);
					else if (owns) el.remove();
				} else inserted = true;
			}
		} else if (replacement) parent.insertBefore(replacement, marker);
		if (replacement && (marker || replacement[$$SLOT])) replacement[$$SLOT] = marker || parent;
	}
	var ajaxHooker$1 = (function() {
		"use strict";
		const version = "1.4.8";
		const hookInst = {
			hookFns: [],
			filters: []
		};
		const win = window.unsafeWindow || document.defaultView || window;
		let winAh = win.__ajaxHooker;
		const resProto = win.Response.prototype;
		const xhrResponses = [
			"response",
			"responseText",
			"responseXML"
		];
		const fetchResponses = [
			"arrayBuffer",
			"blob",
			"formData",
			"json",
			"text"
		];
		const xhrExtraProps = [
			"responseType",
			"timeout",
			"withCredentials"
		];
		const fetchExtraProps = [
			"cache",
			"credentials",
			"integrity",
			"keepalive",
			"mode",
			"priority",
			"redirect",
			"referrer",
			"referrerPolicy",
			"signal"
		];
		const xhrAsyncEvents = [
			"readystatechange",
			"load",
			"loadend"
		];
		const getType = {}.toString.call.bind({}.toString);
		const getDescriptor = Object.getOwnPropertyDescriptor.bind(Object);
		const emptyFn = () => {};
		const errorFn = (e) => console.error(e);
		function isThenable(obj) {
			return obj && ["object", "function"].includes(typeof obj) && typeof obj.then === "function";
		}
		function catchError(fn, ...args) {
			try {
				const result = fn(...args);
				if (isThenable(result)) return result.then(null, errorFn);
				return result;
			} catch (err) {
				console.error(err);
			}
		}
		function defineProp(obj, prop, getter, setter) {
			Object.defineProperty(obj, prop, {
				configurable: true,
				enumerable: true,
				get: getter,
				set: setter
			});
		}
		function readonly(obj, prop, value = obj[prop]) {
			defineProp(obj, prop, () => value, emptyFn);
		}
		function writable(obj, prop, value = obj[prop]) {
			Object.defineProperty(obj, prop, {
				configurable: true,
				enumerable: true,
				writable: true,
				value
			});
		}
		function parseHeaders(obj) {
			const headers = {};
			switch (getType(obj)) {
				case "[object String]":
					for (const line of obj.trim().split(/[\r\n]+/)) {
						const [header, value] = line.split(/(?<=^[^:]+)\s*:\s*/);
						if (!value) continue;
						const lheader = header.toLowerCase();
						headers[lheader] = lheader in headers ? `${headers[lheader]}, ${value}` : value;
					}
					break;
				case "[object Headers]":
					for (const [key, val] of obj) headers[key] = val;
					break;
				case "[object Object]": return { ...obj };
			}
			return headers;
		}
		function stopImmediatePropagation() {
			this.ajaxHooker_isStopped = true;
		}
		class SyncThenable {
			then(fn) {
				fn && fn();
				return new SyncThenable();
			}
		}
		class AHRequest {
			constructor(request) {
				this.request = request;
				this.requestClone = { ...this.request };
			}
			_recoverRequestKey(key) {
				if (key in this.requestClone) this.request[key] = this.requestClone[key];
				else delete this.request[key];
			}
			shouldFilter(filters) {
				const { type, url, method, async } = this.request;
				return filters.length && !filters.find((obj) => {
					switch (true) {
						case obj.type && obj.type !== type:
						case getType(obj.url) === "[object String]" && !url.includes(obj.url):
						case getType(obj.url) === "[object RegExp]" && !obj.url.test(url):
						case obj.method && obj.method.toUpperCase() !== method.toUpperCase():
						case "async" in obj && obj.async !== async: return false;
					}
					return true;
				});
			}
			waitForRequestKeys() {
				if (!this.request.async) {
					win.__ajaxHooker.hookInsts.forEach(({ hookFns, filters }) => {
						if (this.shouldFilter(filters)) return;
						hookFns.forEach((fn) => {
							if (getType(fn) === "[object Function]") catchError(fn, this.request);
						});
						for (const key in this.request) if (isThenable(this.request[key])) this._recoverRequestKey(key);
					});
					return new SyncThenable();
				}
				const promises = [];
				const ignoreKeys = new Set([
					"type",
					"async",
					"response"
				]);
				win.__ajaxHooker.hookInsts.forEach(({ hookFns, filters }) => {
					if (this.shouldFilter(filters)) return;
					promises.push(Promise.all(hookFns.map((fn) => catchError(fn, this.request))).then(() => {
						const requestKeys = [];
						for (const key in this.request) !ignoreKeys.has(key) && requestKeys.push(key);
						return Promise.all(requestKeys.map((key) => Promise.resolve(this.request[key]).then((val) => this.request[key] = val, () => this._recoverRequestKey(key))));
					}));
				});
				return Promise.all(promises);
			}
			waitForResponseKeys(response) {
				const responseKeys = this.request.type === "xhr" ? xhrResponses : fetchResponses;
				if (!this.request.async) {
					if (getType(this.request.response) === "[object Function]") {
						catchError(this.request.response, response);
						responseKeys.forEach((key) => {
							if ("get" in getDescriptor(response, key) || isThenable(response[key])) delete response[key];
						});
					}
					return new SyncThenable();
				}
				return Promise.resolve(catchError(this.request.response, response)).then(() => Promise.all(responseKeys.map((key) => {
					const descriptor = getDescriptor(response, key);
					if (descriptor && "value" in descriptor) return Promise.resolve(descriptor.value).then((val) => response[key] = val, () => delete response[key]);
					else delete response[key];
				})));
			}
		}
		const proxyHandler = {
			get(target, prop) {
				const descriptor = getDescriptor(target, prop);
				if (descriptor && !descriptor.configurable && !descriptor.writable && !descriptor.get) return target[prop];
				const ah = target.__ajaxHooker;
				if (ah && ah.proxyProps) {
					if (prop in ah.proxyProps) {
						const pDescriptor = ah.proxyProps[prop];
						if ("get" in pDescriptor) return pDescriptor.get();
						if (typeof pDescriptor.value === "function") return pDescriptor.value.bind(ah);
						return pDescriptor.value;
					}
					if (typeof target[prop] === "function") return target[prop].bind(target);
				}
				return target[prop];
			},
			set(target, prop, value) {
				const descriptor = getDescriptor(target, prop);
				if (descriptor && !descriptor.configurable && !descriptor.writable && !descriptor.set) return true;
				const ah = target.__ajaxHooker;
				if (ah && ah.proxyProps && prop in ah.proxyProps) {
					const pDescriptor = ah.proxyProps[prop];
					pDescriptor.set ? pDescriptor.set(value) : pDescriptor.value = value;
				} else target[prop] = value;
				return true;
			}
		};
		class XhrHooker {
			constructor(xhr) {
				const ah = this;
				Object.assign(ah, {
					originalXhr: xhr,
					proxyXhr: new Proxy(xhr, proxyHandler),
					resThenable: new SyncThenable(),
					proxyProps: {},
					proxyEvents: {}
				});
				xhr.addEventListener("readystatechange", (e) => {
					if (ah.proxyXhr.readyState === 4 && ah.request && typeof ah.request.response === "function") {
						const response = {
							finalUrl: ah.proxyXhr.responseURL,
							status: ah.proxyXhr.status,
							responseHeaders: parseHeaders(ah.proxyXhr.getAllResponseHeaders())
						};
						const tempValues = {};
						for (const key of xhrResponses) {
							try {
								tempValues[key] = ah.originalXhr[key];
							} catch (err) {}
							defineProp(response, key, () => {
								return response[key] = tempValues[key];
							}, (val) => {
								delete response[key];
								response[key] = val;
							});
						}
						ah.resThenable = new AHRequest(ah.request).waitForResponseKeys(response).then(() => {
							for (const key of xhrResponses) ah.proxyProps[key] = { get: () => {
								if (!(key in response)) response[key] = tempValues[key];
								return response[key];
							} };
						});
					}
					ah.dispatchEvent(e);
				});
				xhr.addEventListener("load", (e) => ah.dispatchEvent(e));
				xhr.addEventListener("loadend", (e) => ah.dispatchEvent(e));
				for (const evt of xhrAsyncEvents) {
					const onEvt = "on" + evt;
					ah.proxyProps[onEvt] = {
						get: () => ah.proxyEvents[onEvt] || null,
						set: (val) => ah.addEvent(onEvt, val)
					};
				}
				for (const method of [
					"setRequestHeader",
					"addEventListener",
					"removeEventListener",
					"open",
					"send"
				]) ah.proxyProps[method] = { value: ah[method] };
			}
			toJSON() {}
			addEvent(type, event) {
				if (type.startsWith("on")) this.proxyEvents[type] = typeof event === "function" ? event : null;
				else {
					if (typeof event === "object" && event !== null) event = event.handleEvent;
					if (typeof event !== "function") return;
					this.proxyEvents[type] = this.proxyEvents[type] || new Set();
					this.proxyEvents[type].add(event);
				}
			}
			removeEvent(type, event) {
				if (type.startsWith("on")) this.proxyEvents[type] = null;
				else {
					if (typeof event === "object" && event !== null) event = event.handleEvent;
					this.proxyEvents[type] && this.proxyEvents[type].delete(event);
				}
			}
			dispatchEvent(e) {
				e.stopImmediatePropagation = stopImmediatePropagation;
				defineProp(e, "target", () => this.proxyXhr);
				defineProp(e, "currentTarget", () => this.proxyXhr);
				defineProp(e, "srcElement", () => this.proxyXhr);
				this.proxyEvents[e.type] && this.proxyEvents[e.type].forEach((fn) => {
					this.resThenable.then(() => !e.ajaxHooker_isStopped && fn.call(this.proxyXhr, e));
				});
				if (e.ajaxHooker_isStopped) return;
				const onEvent = this.proxyEvents["on" + e.type];
				onEvent && this.resThenable.then(onEvent.bind(this.proxyXhr, e));
			}
			setRequestHeader(header, value) {
				this.originalXhr.setRequestHeader(header, value);
				if (!this.request) return;
				const headers = this.request.headers;
				headers[header] = header in headers ? `${headers[header]}, ${value}` : value;
			}
			addEventListener(...args) {
				if (xhrAsyncEvents.includes(args[0])) this.addEvent(args[0], args[1]);
				else this.originalXhr.addEventListener(...args);
			}
			removeEventListener(...args) {
				if (xhrAsyncEvents.includes(args[0])) this.removeEvent(args[0], args[1]);
				else this.originalXhr.removeEventListener(...args);
			}
			open(method, url, async = true, ...args) {
				this.request = {
					type: "xhr",
					url: url.toString(),
					method: method.toUpperCase(),
					abort: false,
					headers: {},
					data: null,
					response: null,
					async: !!async
				};
				this.openArgs = args;
				this.resThenable = new SyncThenable();
				[
					"responseURL",
					"readyState",
					"status",
					"statusText",
					...xhrResponses
				].forEach((key) => {
					delete this.proxyProps[key];
				});
				return this.originalXhr.open(method, url, async, ...args);
			}
			send(data) {
				const ah = this;
				const xhr = ah.originalXhr;
				const request = ah.request;
				if (!request) return xhr.send(data);
				request.data = data;
				new AHRequest(request).waitForRequestKeys().then(() => {
					if (request.abort) {
						if (typeof request.response === "function") {
							Object.assign(ah.proxyProps, {
								responseURL: { value: request.url },
								readyState: { value: 4 },
								status: { value: 200 },
								statusText: { value: "OK" }
							});
							xhrAsyncEvents.forEach((evt) => xhr.dispatchEvent(new Event(evt)));
						}
					} else {
						xhr.open(request.method, request.url, request.async, ...ah.openArgs);
						for (const header in request.headers) xhr.setRequestHeader(header, request.headers[header]);
						for (const prop of xhrExtraProps) if (prop in request) xhr[prop] = request[prop];
						xhr.send(request.data);
					}
				});
			}
		}
		function fakeXHR() {
			const xhr = new winAh.realXHR();
			if ("__ajaxHooker" in xhr) console.warn("检测到不同版本的ajaxHooker，可能发生冲突！");
			xhr.__ajaxHooker = new XhrHooker(xhr);
			return xhr.__ajaxHooker.proxyXhr;
		}
		fakeXHR.prototype = win.XMLHttpRequest.prototype;
		Object.keys(win.XMLHttpRequest).forEach((key) => fakeXHR[key] = win.XMLHttpRequest[key]);
		function fakeFetch(url, options = {}) {
			if (!url) return winAh.realFetch.call(win, url, options);
			return new Promise(async (resolve, reject) => {
				const init = {};
				if (getType(url) === "[object Request]") {
					init.method = url.method;
					init.headers = url.headers;
					if (url.body) init.body = await url.arrayBuffer();
					for (const prop of fetchExtraProps) init[prop] = url[prop];
					url = url.url;
				}
				url = url.toString();
				Object.assign(init, options);
				init.method = init.method || "GET";
				init.headers = init.headers || {};
				const request = {
					type: "fetch",
					url,
					method: init.method.toUpperCase(),
					abort: false,
					headers: parseHeaders(init.headers),
					data: init.body,
					response: null,
					async: true
				};
				const req = new AHRequest(request);
				await req.waitForRequestKeys();
				if (request.abort) {
					if (typeof request.response === "function") {
						const response = {
							finalUrl: request.url,
							status: 200,
							responseHeaders: {}
						};
						await req.waitForResponseKeys(response);
						const key = fetchResponses.find((k) => k in response);
						let val = response[key];
						if (key === "json" && typeof val === "object") val = catchError(JSON.stringify.bind(JSON), val);
						const res = new Response(val, {
							status: 200,
							statusText: "OK"
						});
						defineProp(res, "type", () => "basic");
						defineProp(res, "url", () => request.url);
						resolve(res);
					} else reject(new DOMException("aborted", "AbortError"));
					return;
				}
				init.method = request.method;
				init.headers = request.headers;
				init.body = request.data;
				for (const prop of fetchExtraProps) if (prop in request) init[prop] = request[prop];
				winAh.realFetch.call(win, request.url, init).then((res) => {
					if (typeof request.response === "function") {
						const response = {
							finalUrl: res.url,
							status: res.status,
							responseHeaders: parseHeaders(res.headers)
						};
						if (res.ok) fetchResponses.forEach((key) => res[key] = function() {
							if (key in response) return Promise.resolve(response[key]);
							return resProto[key].call(this).then((val) => {
								response[key] = val;
								return req.waitForResponseKeys(response).then(() => key in response ? response[key] : val);
							});
						});
						else catchError(request.response, response);
					}
					resolve(res);
				}, reject);
			});
		}
		function fakeFetchClone() {
			const descriptors = Object.getOwnPropertyDescriptors(this);
			const res = winAh.realFetchClone.call(this);
			Object.defineProperties(res, descriptors);
			return res;
		}
		winAh = win.__ajaxHooker = winAh || {
			version,
			fakeXHR,
			fakeFetch,
			fakeFetchClone,
			realXHR: win.XMLHttpRequest,
			realFetch: win.fetch,
			realFetchClone: resProto.clone,
			hookInsts: new Set()
		};
		if (winAh.version !== version) console.warn("检测到不同版本的ajaxHooker，可能发生冲突！");
		win.XMLHttpRequest = winAh.fakeXHR;
		win.fetch = winAh.fakeFetch;
		resProto.clone = winAh.fakeFetchClone;
		winAh.hookInsts.add(hookInst);
		class AHFunction extends Function {
			call(thisArg, ...args) {
				if (thisArg && thisArg.__ajaxHooker && thisArg.__ajaxHooker.proxyXhr === thisArg) thisArg = thisArg.__ajaxHooker.originalXhr;
				return Reflect.apply(this, thisArg, args);
			}
			apply(thisArg, args) {
				if (thisArg && thisArg.__ajaxHooker && thisArg.__ajaxHooker.proxyXhr === thisArg) thisArg = thisArg.__ajaxHooker.originalXhr;
				return Reflect.apply(this, thisArg, args || []);
			}
		}
		function hookSecsdk(csrf) {
			Object.setPrototypeOf(csrf.nativeXMLHttpRequestSetRequestHeader, AHFunction.prototype);
			Object.setPrototypeOf(csrf.nativeXMLHttpRequestOpen, AHFunction.prototype);
			Object.setPrototypeOf(csrf.nativeXMLHttpRequestSend, AHFunction.prototype);
		}
		if (win.secsdk) {
			if (win.secsdk.csrf && win.secsdk.csrf.nativeXMLHttpRequestOpen) hookSecsdk(win.secsdk.csrf);
		} else defineProp(win, "secsdk", emptyFn, (secsdk) => {
			delete win.secsdk;
			win.secsdk = secsdk;
			defineProp(secsdk, "csrf", emptyFn, (csrf) => {
				delete secsdk.csrf;
				secsdk.csrf = csrf;
				if (csrf.nativeXMLHttpRequestOpen) hookSecsdk(csrf);
			});
		});
		return {
			hook: (fn) => hookInst.hookFns.push(fn),
			filter: (arr) => {
				if (Array.isArray(arr)) hookInst.filters = arr;
			},
			protect: () => {
				readonly(win, "XMLHttpRequest", winAh.fakeXHR);
				readonly(win, "fetch", winAh.fakeFetch);
				readonly(resProto, "clone", winAh.fakeFetchClone);
			},
			unhook: () => {
				winAh.hookInsts.delete(hookInst);
				if (!winAh.hookInsts.size) {
					writable(win, "XMLHttpRequest", winAh.realXHR);
					writable(win, "fetch", winAh.realFetch);
					writable(resProto, "clone", winAh.realFetchClone);
					delete win.__ajaxHooker;
				}
			}
		};
	})();
	var elmGetter$1 = (function() {
		const win = window.unsafeWindow || document.defaultView || window;
		const doc = win.document;
		const listeners = new WeakMap();
		let mode = "css";
		let $;
		const elProto = win.Element.prototype;
		const matches = elProto.matches || elProto.matchesSelector || elProto.webkitMatchesSelector || elProto.mozMatchesSelector || elProto.oMatchesSelector;
		const MutationObs = win.MutationObserver || win.WebkitMutationObserver || win.MozMutationObserver;
		let defaultTimeout = 0;
		let defaultOnTimeout = () => null;
		function addObserver(target, callback) {
			const observer = new MutationObs((mutations) => {
				for (const mutation of mutations) {
					if (mutation.type === "attributes") {
						callback(mutation.target, "attr");
						if (observer.canceled) return;
					}
					for (const node of mutation.addedNodes) {
						if (node instanceof Element) callback(node, "insert");
						if (observer.canceled) return;
					}
				}
			});
			observer.canceled = false;
			observer.observe(target, {
				childList: true,
				subtree: true,
				attributes: true
			});
			return () => {
				observer.canceled = true;
				observer.disconnect();
			};
		}
		function addFilter(target, filter) {
			let listener = listeners.get(target);
			if (!listener) {
				listener = {
					filters: new Set(),
					remove: addObserver(target, (el, reason) => listener.filters.forEach((f) => f(el, reason)))
				};
				listeners.set(target, listener);
			}
			listener.filters.add(filter);
		}
		function removeFilter(target, filter) {
			const listener = listeners.get(target);
			if (!listener) return;
			listener.filters.delete(filter);
			if (!listener.filters.size) {
				listener.remove();
				listeners.delete(target);
			}
		}
		function query(selector, parent, root, curMode, reason) {
			switch (curMode) {
				case "css":
					if (reason === "attr") return matches.call(parent, selector) ? parent : null;
					return parent !== root && matches.call(parent, selector) ? parent : parent.querySelector(selector);
				case "jquery": {
					if (reason === "attr") return $(parent).is(selector) ? $(parent) : null;
					const jNodes = $(parent !== root ? parent : []).add([...parent.querySelectorAll("*")]).filter(selector);
					return jNodes.length ? $(jNodes.get(0)) : null;
				}
				case "xpath": {
					const ownerDoc = parent.ownerDocument || parent;
					selector += "/self::*";
					return ownerDoc.evaluate(selector, reason === "attr" ? root : parent, null, 9, null).singleNodeValue;
				}
			}
		}
		function queryAll(selector, parent, root, curMode, reason) {
			switch (curMode) {
				case "css": {
					if (reason === "attr") return matches.call(parent, selector) ? [parent] : [];
					const checkParent = parent !== root && matches.call(parent, selector);
					const result = parent.querySelectorAll(selector);
					return checkParent ? [parent, ...result] : [...result];
				}
				case "jquery": {
					if (reason === "attr") return $(parent).is(selector) ? [$(parent)] : [];
					const jNodes = $(parent !== root ? parent : []).add([...parent.querySelectorAll("*")]).filter(selector);
					return $.map(jNodes, (el) => $(el));
				}
				case "xpath": {
					const ownerDoc = parent.ownerDocument || parent;
					selector += "/self::*";
					const xPathResult = ownerDoc.evaluate(selector, reason === "attr" ? root : parent, null, 7, null);
					const result = [];
					for (let i = 0; i < xPathResult.snapshotLength; i++) result.push(xPathResult.snapshotItem(i));
					return result;
				}
			}
		}
		function isJquery(jq) {
			return jq && jq.fn && typeof jq.fn.jquery === "string";
		}
		function getOne(selector, parent, timeout) {
			const curMode = mode;
			return new Promise((resolve) => {
				const node = query(selector, parent, parent, curMode);
				if (node) return resolve(node);
				let timer;
				const filter = (el, reason) => {
					const node = query(selector, el, parent, curMode, reason);
					if (node) {
						removeFilter(parent, filter);
						timer && clearTimeout(timer);
						resolve(node);
					}
				};
				addFilter(parent, filter);
				if (timeout > 0) timer = setTimeout(() => {
					removeFilter(parent, filter);
					const result = defaultOnTimeout(selector);
					if (result !== void 0) resolve(result);
				}, timeout);
			});
		}
		return {
			get currentSelector() {
				return mode;
			},
			get(selector, ...args) {
				let parent = typeof args[0] !== "number" && args.shift() || doc;
				if (mode === "jquery" && parent instanceof $) parent = parent.get(0);
				const timeout = args[0] || defaultTimeout;
				if (Array.isArray(selector)) return Promise.all(selector.map((s) => getOne(s, parent, timeout)));
				return getOne(selector, parent, timeout);
			},
			each(selector, ...args) {
				let parent = typeof args[0] !== "function" && args.shift() || doc;
				if (mode === "jquery" && parent instanceof $) parent = parent.get(0);
				const callback = args[0];
				const curMode = mode;
				const refs = new WeakSet();
				for (const node of queryAll(selector, parent, parent, curMode)) {
					refs.add(curMode === "jquery" ? node.get(0) : node);
					if (callback(node, false) === false) return;
				}
				const filter = (el, reason) => {
					for (const node of queryAll(selector, el, parent, curMode, reason)) {
						const _el = curMode === "jquery" ? node.get(0) : node;
						if (refs.has(_el)) break;
						refs.add(_el);
						if (callback(node, true) === false) return removeFilter(parent, filter);
					}
				};
				addFilter(parent, filter);
			},
			create(domString, ...args) {
				const returnList = typeof args[0] === "boolean" && args.shift();
				const parent = args[0];
				const template = doc.createElement("template");
				template.innerHTML = domString;
				const node = template.content.firstElementChild;
				if (!node) return null;
				parent ? parent.appendChild(node) : node.remove();
				if (returnList) {
					const list = {};
					node.querySelectorAll("[id]").forEach((el) => list[el.id] = el);
					list[0] = node;
					return list;
				}
				return node;
			},
			selector(desc) {
				switch (true) {
					case isJquery(desc):
						$ = desc;
						return mode = "jquery";
					case !desc || typeof desc.toLowerCase !== "function": return mode = "css";
					case desc.toLowerCase() === "jquery":
						for (const jq of [
							window.jQuery,
							window.$,
							win.jQuery,
							win.$
						]) if (isJquery(jq)) {
							$ = jq;
							break;
						}
						return mode = $ ? "jquery" : "css";
					case desc.toLowerCase() === "xpath": return mode = "xpath";
					default: return mode = "css";
				}
			},
			onTimeout(...args) {
				defaultTimeout = typeof args[0] === "number" && args.shift() || defaultTimeout;
				defaultOnTimeout = args[0] || defaultOnTimeout;
			}
		};
	})();
	function gmCookie$1(url, api) {
		const gc = api || window.GM_cookie;
		if (!gc) return Promise.reject(new Error("缺少GM_cookie，请先通过@grant引入！"));
		return new Promise((resolve, reject) => {
			gc("list", { url }, (cookie, error) => {
				if (error || !Array.isArray(cookie)) reject(error);
				else {
					const promises = [];
					async function alldone() {
						await Promise.all(promises);
						promises.length = 0;
					}
					function proxySet(target, prop, value) {
						if (prop !== "name" && target[prop] !== value) {
							promises.push(new Promise((resolve) => {
								gc("set", {
									...target,
									url
								}, resolve);
							}));
							target[prop] = value;
						}
					}
					const cookieObj = {};
					Object.defineProperty(cookieObj, "$alldone", { value: alldone });
					for (const item of cookie) cookieObj[item.name] = new Proxy(item, { set: proxySet });
					resolve(new Proxy(cookieObj, {
						set: function(target, prop, value) {
							value.name = prop;
							promises.push(new Promise((resolve) => {
								gc("set", {
									...value,
									url
								}, resolve);
							}));
							target[prop] = new Proxy(value, { set: proxySet });
							return true;
						},
						deleteProperty: function(target, prop) {
							prop !== "$alldone" && target[prop] && promises.push(new Promise((resolve) => {
								gc("delete", {
									...target[prop],
									url
								}, resolve);
							}));
							return delete target[prop];
						}
					}));
				}
			});
		});
	}
	var ajaxHooker = ajaxHooker$1;
	var elmGetter = elmGetter$1;
	var gmCookie = gmCookie$1;
	var _GM_cookie = (() => typeof GM_cookie != "undefined" ? GM_cookie : void 0)();
	var _GM_getValue = (() => typeof GM_getValue != "undefined" ? GM_getValue : void 0)();
	var _GM_registerMenuCommand = (() => typeof GM_registerMenuCommand != "undefined" ? GM_registerMenuCommand : void 0)();
	var _GM_setValue = (() => typeof GM_setValue != "undefined" ? GM_setValue : void 0)();
	var site_default = "html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search){-webkit-text-size-adjust:100%;width:100%!important;max-width:100%!important;overflow-x:hidden!important}html.anx-mobile:is(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search){-webkit-text-size-adjust:100%;width:100%!important;max-width:100%!important;overflow-x:hidden!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search) body{-webkit-text-size-adjust:100%;width:100%!important;max-width:100%!important;overflow-x:hidden!important}html.anx-mobile:is(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search) body{-webkit-text-size-adjust:100%;width:100%!important;max-width:100%!important;overflow-x:hidden!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search) body{touch-action:manipulation!important}html.anx-mobile:is(.anx-page-document,.anx-page-document-search,.anx-page-maximize,.anx-page-search) body{touch-action:manipulation!important}html.anx-mobile.anx-page-maximize .maximize-fragment-holder{touch-action:pan-x pan-y!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent{touch-action:pan-x pan-y!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent{touch-action:pan-x pan-y!important}html.anx-mobile.anx-page-maximize .maximize-fragment-holder{width:100%!important;left:0!important;right:0!important}html.anx-mobile.anx-page-maximize #maximize .ui-splitbar,html.anx-mobile.anx-page-maximize .ui-splitbar{display:none!important}html.anx-mobile.anx-page-maximize #viewerContent{width:100%!important}html.anx-mobile.anx-page-maximize #maximizeIllustration{z-index:815!important;pointer-events:none!important;background:#fff!important;width:min(92vw,430px)!important;height:auto!important;transition:transform .22s!important;position:fixed!important;top:51px!important;bottom:0!important;left:auto!important;right:0!important;transform:translate(105%)!important;box-shadow:-4px 0 18px #00000047!important}html.anx-mobile.anx-page-maximize.anx-image-open #maximizeIllustration{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-maximize #maximizeIllustration #maxIllusPanel,html.anx-mobile.anx-page-maximize #maximizeIllustration #illustration-container{width:100%!important;height:100%!important}html.anx-mobile.anx-page-maximize #maximizeIllustration #illustration-content,html.anx-mobile.anx-page-maximize #maximizeIllustration #main-illus{width:100%!important}html.anx-mobile adns-illustration-deux-dimension #illustration-content,html.anx-mobile adns-illustration-deux-dimension #main-illus,html.anx-mobile adns-illustration-deux-dimension #main-svg,html.anx-mobile adns-illustration-deux-dimension #panel-illus{touch-action:none!important}html.anx-mobile adns-illustration-panel #toolbar{-webkit-overflow-scrolling:touch;scrollbar-width:none;touch-action:pan-x!important;flex-wrap:nowrap!important;justify-content:flex-start!important;gap:1px!important;height:44px!important;min-height:44px!important;max-height:44px!important;padding:1px 0!important;overflow:auto hidden!important}html.anx-mobile adns-illustration-panel #toolbar::-webkit-scrollbar{display:none!important}html.anx-mobile adns-illustration-panel #toolbar>div.flex,html.anx-mobile adns-illustration-panel #toolbar #illustration-menu,html.anx-mobile adns-illustration-panel #toolbar adns-illustration-deux-dimension-menu{display:contents!important}html.anx-mobile adns-illustration-panel #toolbar button{flex:0 0 38px!important;width:38px!important;min-width:38px!important;height:42px!important;position:static!important}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=PreviousIllus]{order:1}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Previous]{order:2}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Next]{order:3}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=NextIllus]{order:4}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Zoom\\ in]{order:5}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Zoom\\ out]{order:6}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=\"Fit to window\"]{order:7}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Open\\ panel]{order:8}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Print\\ illus]{order:9}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Rotate\\ left]{order:10}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Rotate\\ right]{order:11}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Toggle\\ hotspots]{order:12}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Full\\ Screen]{order:13}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Move]{order:14}html.anx-mobile adns-illustration-panel #toolbar button[aria-label=Close]{order:15}html.anx-mobile adns-illustration-deux-dimension #panel{z-index:900!important;touch-action:none!important;border-radius:8px!important;position:fixed!important;box-shadow:0 10px 30px #00000059!important}html.anx-mobile adns-illustration-deux-dimension #zoom-indic,html.anx-mobile adns-illustration-deux-dimension #panel-header,html.anx-mobile adns-illustration-deux-dimension [id^=panel-]{touch-action:none!important}html.anx-mobile adns-illustration-deux-dimension #panel-header{height:36px!important}html.anx-mobile adns-illustration-deux-dimension #panel-top,html.anx-mobile adns-illustration-deux-dimension #panel-bottom{height:14px!important}html.anx-mobile adns-illustration-deux-dimension #panel-left,html.anx-mobile adns-illustration-deux-dimension #panel-right{width:14px!important}html.anx-mobile adns-illustration-deux-dimension .panel-corner{width:24px!important;height:24px!important}html.anx-mobile adns-illustration-deux-dimension #panel-header:after{content:\"\";background:#00000059;border-radius:2px;width:38px;height:4px;margin-left:-19px;position:absolute;top:5px;left:50%}html.anx-mobile.anx-page-document-search #searchPanel,html.anx-mobile.anx-page-document-search #searchPanel ui-layout{width:100%!important;height:100%!important}html.anx-mobile.anx-page-document-search #leftContainer{pointer-events:auto!important;width:100%!important;height:100%!important;box-shadow:none!important;z-index:auto!important;background:0 0!important;position:static!important;top:auto!important;left:0!important;overflow:visible!important;transform:none!important}html.anx-mobile.anx-page-document-search #leftContainer .contentResult{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;width:100%!important;max-width:100%!important;height:100%!important;overflow:auto!important}html.anx-mobile.anx-page-document-search #leftContainer .contentResult *{max-width:100%!important}html.anx-mobile.anx-page-document-search #leftContainer .contentResult .layout-row{flex-wrap:wrap}html.anx-mobile.anx-page-document-search adns-menu.documentMenu,html.anx-mobile.anx-page-document-search #mainslider{display:none!important}html.anx-mobile.anx-page-document-search #content,html.anx-mobile.anx-page-document-search .pdfHeight,html.anx-mobile.anx-page-document-search #subcontent,html.anx-mobile.anx-page-document-search #docContent{width:100%!important}html.anx-mobile.anx-page-document-search #subcontent{flex:100%!important;min-width:0!important}html.anx-mobile.anx-page-search #searchPanel ui-layout{width:100%!important}html.anx-mobile.anx-page-search #searchPanel .ui-splitbar{display:none!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer{width:100%!important;left:0!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #rightPanel,html.anx-mobile.anx-page-search.anx-search-detail #rightContainer adns-viewer,html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #viewerContent{width:100%!important}html.anx-mobile.anx-page-search.anx-search-detail #leftContainer{left:0!important;top:var(--anx-search-top,175px)!important;z-index:815!important;background:#fff!important;width:min(88vw,380px)!important;height:auto!important;transition:transform .22s!important;position:fixed!important;bottom:0!important;overflow:auto!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-search.anx-search-results-open #leftContainer{transform:none!important}html.anx-mobile.anx-page-search.anx-search-detail #leftContainer .contentResult{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;width:100%!important;max-width:100%!important;height:100%!important;overflow:auto!important}html.anx-mobile.anx-page-search.anx-search-detail #leftContainer .md-card{max-width:100%!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #viewerContent{-webkit-overflow-scrolling:touch;touch-action:auto!important;padding:8px!important;overflow:auto!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #viewerContent img,html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #viewerContent svg,html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #viewerContent canvas{max-width:100%!important;height:auto!important}html.anx-mobile.anx-page-search #dataSearch>adns-menu{z-index:820!important;pointer-events:none!important;width:min(90vw,380px)!important;height:auto!important;transition:transform .22s!important;display:flex!important;position:fixed!important;top:51px!important;bottom:0!important;left:0!important;overflow:auto!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-search.anx-context-open #dataSearch>adns-menu{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-search #mainslider{display:none!important}html.anx-mobile.anx-page-search #dataSearch>.search-container{flex:100%!important;width:100%!important;min-width:0!important}html.anx-mobile.anx-page-search #searchContent,html.anx-mobile.anx-page-search .searchtextContent,html.anx-mobile.anx-page-search .searchwiringContent{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-search adns-searchbar{width:100%!important;max-width:100%!important;margin-left:0!important;margin-right:0!important}html.anx-mobile.anx-page-search adns-searchbar>div,html.anx-mobile.anx-page-search adns-searchbar form{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-search input.searchBarFullWidth{flex:auto!important;width:auto!important;min-width:0!important;font-size:16px!important}html.anx-mobile.anx-page-search #content adns-tabs-bar #tabcontainer,html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle{width:100%!important}html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle{margin:0!important;padding:0!important;display:flex!important}html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle>li{float:none!important;white-space:normal!important;flex:1 1 0!important;align-items:center!important;width:auto!important;min-width:0!important;height:51px!important;padding:4px 8px 4px 12px!important;display:flex!important}html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle>li>div{flex:auto!important;min-width:0!important;height:auto!important;margin:0!important;padding:0!important}html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle>li>div,html.anx-mobile.anx-page-search #content adns-tabs-bar ul.subtabStyle label{white-space:normal!important;line-height:1.25!important}html.anx-mobile.anx-page-library #content>.layout-row>adns-menu{z-index:820!important;pointer-events:none!important;width:min(90vw,380px)!important;height:auto!important;transition:transform .22s!important;display:flex!important;position:fixed!important;top:51px!important;bottom:0!important;left:0!important;overflow:auto!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-library.anx-context-open #content>.layout-row>adns-menu{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-library #content>.layout-row>div.layout-column:not(#mainslider){flex:100%!important;width:100%!important;min-width:0!important}html.anx-mobile.anx-page-library #content>.layout-row>#mainslider{display:none!important}html.anx-mobile.anx-page-library #content adns-tabs-bar:not(:has(li:nth-child(2))){visibility:hidden!important}html.anx-mobile.anx-page-library #libraryContent{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-library adns-searchbar,html.anx-mobile.anx-page-library adns-searchbar>div,html.anx-mobile.anx-page-library adns-searchbar form{width:100%!important;max-width:100%!important;margin-left:0!important;margin-right:0!important}html.anx-mobile.anx-page-library input.searchBarFullWidth{flex:auto!important;width:auto!important;min-width:0!important;font-size:16px!important}html.anx-mobile.anx-page-library .subTitle{box-sizing:border-box!important;flex-wrap:wrap!important;align-items:center!important;gap:4px 14px!important;width:100%!important;height:auto!important;min-height:44px!important;margin-left:0!important;margin-right:0!important;padding:4px 12px!important;display:flex!important}html.anx-mobile.anx-page-library .rev-title-toggleholder{width:auto!important;max-width:100%!important}html.anx-mobile.anx-page-library .catalogResult{-webkit-overflow-scrolling:touch;touch-action:auto!important;width:100%!important;max-width:100%!important;padding:0 8px!important}html.anx-mobile.anx-page-library adns-catalog-item{width:100%!important;max-width:100%!important;display:block!important}html.anx-mobile.anx-page-library adns-catalog-item .md-card{width:auto!important;max-width:100%!important;margin:8px 0!important}html.anx-mobile.anx-page-library adns-catalog-item .md-card-title-text{flex-wrap:wrap!important;align-items:flex-start!important;gap:0 8px!important;padding:10px 8px 6px!important;display:flex!important}html.anx-mobile.anx-page-library adns-catalog-item .md-card-avatar{flex:none!important}html.anx-mobile.anx-page-library adns-catalog-item .md-card-title-text>.layout-column{flex:220px!important;min-width:0!important}html.anx-mobile.anx-page-library adns-catalog-item .md-title{white-space:normal!important;text-overflow:clip!important;height:auto!important;max-height:none!important;font-size:15px!important;line-height:1.35!important;overflow:visible!important}html.anx-mobile.anx-page-library adns-catalog-item .md-subhead{white-space:normal!important;font-size:12px!important;line-height:1.45!important}html.anx-mobile.anx-page-library adns-catalog-item .catalog-item-buttons{flex:100%!important;justify-content:flex-end!important;gap:2px!important;width:100%!important;margin-top:4px!important}html.anx-mobile.anx-page-troubleshooting,html.anx-mobile.anx-page-troubleshooting body{touch-action:manipulation!important;width:100%!important;max-width:100%!important;overflow-x:hidden!important}html.anx-mobile.anx-page-troubleshooting #content,html.anx-mobile.anx-page-troubleshooting #content>.layout-row{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-troubleshooting #content>.layout-row>adns-menu{z-index:820!important;pointer-events:none!important;width:min(90vw,380px)!important;height:auto!important;transition:transform .22s!important;display:flex!important;position:fixed!important;top:51px!important;bottom:0!important;left:0!important;overflow:auto!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-troubleshooting.anx-context-open #content>.layout-row>adns-menu{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-troubleshooting #mainslider{display:none!important}html.anx-mobile.anx-page-troubleshooting #content>.layout-row>div.flex.layout-column{flex:100%!important;width:100%!important;min-width:0!important}html.anx-mobile.anx-page-troubleshooting #troubleshootingContent{width:100%!important;height:100%!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar{flex:none!important;width:100%!important;max-width:100%!important;height:auto!important}html.anx-mobile.anx-page-troubleshooting.anx-tbs-collapsed #tbsSearchBar{display:none!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .inputItem,html.anx-mobile.anx-page-troubleshooting #tbsSearchBar md-input-container,html.anx-mobile.anx-page-troubleshooting #tbsSearchBar md-select,html.anx-mobile.anx-page-troubleshooting #tbsSearchBar input{box-sizing:border-box!important;width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar form{box-sizing:border-box!important;flex-wrap:wrap!important;align-items:flex-start!important;width:100%!important;padding-left:5px!important;padding-right:5px!important;display:flex!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar form>div.flex{width:100%!important;margin-left:0!important;margin-right:0!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .typeSelectInput{flex:100%!important;width:100%!important;height:auto!important;margin-left:0!important;margin-right:0!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .typeSelectInput select{box-sizing:border-box!important;width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar #filter_list{flex:100%!important;width:100%!important;min-width:0!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar #filter_list .inputItem{flex:none!important;width:100%!important;height:auto!important;margin-left:0!important;margin-right:0!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar #filter_list .inputItem>div{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar #filter_list .refCodeInput>div{flex-wrap:nowrap!important;align-items:center!important;gap:4px!important;width:100%!important;max-width:100%!important;display:flex!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar #filter_list .refCodeInput input{box-sizing:border-box!important;text-align:center!important;flex:0 0 56px!important;width:56px!important;min-width:0!important;max-width:56px!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .search-clear-buttons{flex:0 0 48px!important;align-self:flex-start!important;height:44px!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .search-clear-buttons button{width:44px!important;height:44px!important}html.anx-mobile.anx-page-troubleshooting .maincontent{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:auto!important;flex:auto!important;width:100%!important;max-width:100%!important;min-height:0!important;overflow:auto!important}html.anx-mobile.anx-page-troubleshooting #tbsResultList,html.anx-mobile.anx-page-troubleshooting md-tabs,html.anx-mobile.anx-page-troubleshooting md-tabs-wrapper,html.anx-mobile.anx-page-troubleshooting md-tabs-canvas,html.anx-mobile.anx-page-troubleshooting md-pagination-wrapper{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-troubleshooting md-prev-button,html.anx-mobile.anx-page-troubleshooting md-next-button{display:none!important}html.anx-mobile.anx-page-troubleshooting md-tabs-canvas,html.anx-mobile.anx-page-troubleshooting md-tabs-canvas.md-paginated{width:100%!important;margin-left:0!important;left:0!important}html.anx-mobile.anx-page-troubleshooting md-pagination-wrapper{width:100%!important;left:0!important}html.anx-mobile.anx-page-troubleshooting md-tab-item{text-align:center!important;white-space:normal!important;text-overflow:clip!important;flex:50%!important;justify-content:center!important;align-items:center!important;width:auto!important;max-width:none!important;height:auto!important;min-height:48px!important;padding:4px 6px!important;font-size:12.5px!important;line-height:1.2!important;display:flex!important;overflow:visible!important}html.anx-mobile.anx-page-troubleshooting #tbsSearchBar md-toolbar,html.anx-mobile.anx-page-troubleshooting #tbsSearchBar .layout-row{flex-wrap:wrap!important}html.anx-mobile.anx-page-document adns-menu.documentMenu{z-index:800!important;pointer-events:none!important;width:min(90vw,380px)!important;height:auto!important;transition:transform .22s!important;display:flex!important;position:fixed!important;top:51px!important;bottom:0!important;left:0!important;overflow:auto!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-document.anx-context-open adns-menu.documentMenu{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-document adns-menu.documentMenu>*{max-width:100%!important}html.anx-mobile.anx-page-document adns-menu.documentMenu adns-workingbar,html.anx-mobile.anx-page-document adns-menu.documentMenu adns-working-item,html.anx-mobile.anx-page-document adns-menu.documentMenu md-input-container{width:100%!important;max-width:100%!important}html.anx-mobile:-webkit-any(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :-webkit-any(#dataSearch>adns-menu,#content>.layout-row>adns-menu) adns-workingbar{box-sizing:border-box!important;flex:none!important;width:100%!important;max-width:100%!important;padding:0 12px!important}html.anx-mobile:is(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :is(#dataSearch>adns-menu,#content>.layout-row>adns-menu) adns-workingbar{box-sizing:border-box!important;flex:none!important;width:100%!important;max-width:100%!important;padding:0 12px!important}html.anx-mobile:-webkit-any(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :-webkit-any(#dataSearch>adns-menu,#content>.layout-row>adns-menu) adns-working-item{width:100%!important;max-width:100%!important}html.anx-mobile:is(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :is(#dataSearch>adns-menu,#content>.layout-row>adns-menu) adns-working-item{width:100%!important;max-width:100%!important}html.anx-mobile:-webkit-any(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :-webkit-any(#dataSearch>adns-menu,#content>.layout-row>adns-menu) md-input-container{width:100%!important;max-width:100%!important}html.anx-mobile:is(.anx-page-search,.anx-page-library,.anx-page-troubleshooting).anx-context-open :is(#dataSearch>adns-menu,#content>.layout-row>adns-menu) md-input-container{width:100%!important;max-width:100%!important}html.anx-mobile.anx-page-document #mainslider{display:none!important}html.anx-mobile.anx-page-document #subcontent{flex:100%!important;width:100%!important;min-width:0!important}html.anx-mobile.anx-page-document #docContent,html.anx-mobile.anx-page-document ui-layout{width:100%!important}html.anx-mobile.anx-page-document ui-layout>.ui-splitbar{display:none!important}html.anx-mobile.anx-page-document #rightContainer{width:100%!important;left:0!important;right:auto!important}html.anx-mobile.anx-page-document #viewerContent{width:100%!important}html.anx-mobile.anx-page-document #leftContainer{width:min(86vw,340px)!important;height:calc(100vh - 51px)!important;z-index:810!important;pointer-events:none!important;background:#fff!important;height:calc(100dvh - 51px)!important;transition:transform .22s!important;display:block!important;position:fixed!important;top:51px!important;left:0!important;transform:translate(-105%)!important;box-shadow:4px 0 18px #00000047!important}html.anx-mobile.anx-page-document.anx-tree-open #leftContainer{pointer-events:auto!important;transform:none!important}html.anx-mobile.anx-page-document #leftContainer #tocLeftPanel,html.anx-mobile.anx-page-document #leftContainer #leftPanel{width:100%!important;height:100%!important}html.anx-mobile adns-navbar,html.anx-mobile adns-navbar md-toolbar{max-width:100%!important}html.anx-mobile adns-navbar md-toolbar{justify-content:flex-start!important;padding-right:50px!important;overflow:hidden!important}html.anx-mobile #breadcrumbPanel{white-space:nowrap!important;text-overflow:ellipsis!important;flex:auto!important;min-width:0!important;max-width:none!important;overflow:hidden!important}html.anx-mobile #breadcrumbPanel *{white-space:nowrap!important;text-overflow:ellipsis!important;overflow:hidden!important}html.anx-mobile md-toolbar .action-buttons{flex:none!important}html.anx-mobile adns-navbar adns-tabs-bar,html.anx-mobile adns-navbar .action-buttons{display:none!important}html.anx-mobile adns-navbar .inline_flex>a.centerImage{flex:0 0 44px!important;width:44px!important;min-width:44px!important}html.anx-mobile adns-navbar .inline_flex>a.centerImage .div-fullOnlineImage,html.anx-mobile adns-navbar .inline_flex>a.centerImage h1{display:none!important}html.anx-mobile.anx-page-maximize adns-navbar button[aria-label=Minimize]{width:40px!important;min-width:40px!important;margin:0!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:auto!important;padding-left:10px!important;padding-right:10px!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent{-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:auto!important;padding-left:10px!important;padding-right:10px!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent *{touch-action:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent *{touch-action:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent img{max-width:100%!important;height:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent img{max-width:100%!important;height:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent svg{max-width:100%!important;height:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent svg{max-width:100%!important;height:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent canvas{max-width:100%!important;height:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent canvas{max-width:100%!important;height:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent video{max-width:100%!important;height:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent video{max-width:100%!important;height:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent table{max-width:100%!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent table{max-width:100%!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent .previewDiv{max-width:100%!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent .previewDiv{max-width:100%!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent pre{overflow-x:auto!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent pre{overflow-x:auto!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) adns-viewer #toolbar{width:100%!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) adns-viewer #toolbar{width:100%!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) adns-viewer #tool{flex:none!important}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) adns-viewer #tool{flex:none!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #toolbar{-webkit-overflow-scrolling:touch;touch-action:pan-x!important;scrollbar-width:none!important;flex-wrap:nowrap!important;align-items:center!important;row-gap:0!important;height:44px!important;min-height:44px!important;display:flex!important;overflow:auto hidden!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #toolbar::-webkit-scrollbar{display:none!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #toolbar #information,html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #toolbar #tool{flex-wrap:nowrap!important;flex:none!important;width:auto!important;min-width:0!important}html.anx-mobile.anx-page-search.anx-search-detail #rightContainer #toolbar button{flex:none!important;width:38px!important;min-width:38px!important;height:38px!important}html.anx-mobile .md-dialog-container:not(#linksContent){box-sizing:border-box!important;justify-content:center!important;align-items:center!important;padding:8px!important;display:flex!important;position:fixed!important;top:0!important;bottom:0!important;left:0!important;right:0!important}html.anx-mobile .md-dialog-container:not(#linksContent)>md-dialog{flex-direction:column!important;max-width:100%!important;max-height:100%!important;margin:0!important;display:flex!important;position:relative!important;top:auto!important;left:auto!important;transform:none!important}html.anx-mobile .md-dialog-container:not(#linksContent)>md-dialog>md-dialog-content{-webkit-overflow-scrolling:touch;max-height:calc(100vh - 96px)!important;max-height:calc(100dvh - 96px)!important;overflow:auto!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog .dialog-content{min-width:min(300px,100vw - 32px)}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog .dialog-content>div:last-child{z-index:2!important;background:#fff!important;padding:8px 0!important;position:sticky!important;bottom:0!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog .dialog-content a.tr-dialog{padding:4px 0!important;font-size:15px!important;line-height:1.5!important;display:inline-block!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable,html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable tbody{width:100%!important;display:block!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable colgroup{display:none!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable tr{background:#fff!important;border:1px solid #c5d0dd!important;border-radius:10px!important;margin:8px 0!important;padding:10px 12px!important;display:block!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable tr:active{background:#eef4fb!important}html.anx-mobile .md-dialog-container:not(#linksContent) md-dialog table.refblockTable td{text-align:left!important;white-space:normal!important;overflow-wrap:break-word!important;border:none!important;width:auto!important;padding:2px 0!important;display:block!important}html.anx-mobile .md-open-menu-container{z-index:900!important;max-height:calc(100dvh - 24px)!important;overflow-y:auto!important}html.anx-mobile .md-select-menu-container,html.anx-mobile md-select-menu,html.anx-mobile .md-autocomplete-suggestions-container,html.anx-mobile md-autocomplete-suggestions{z-index:900!important}html.anx-mobile .md-select-backdrop{z-index:890!important}html.anx-mobile md-tooltip._md-panel-position-adjusted{display:none!important}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent::-webkit-scrollbar{width:6px;height:6px}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent::-webkit-scrollbar{width:6px;height:6px}html.anx-mobile:-webkit-any(.anx-page-document,.anx-page-maximize) #viewerContent::-webkit-scrollbar-thumb{background:#00000040;border-radius:3px}html.anx-mobile:is(.anx-page-document,.anx-page-maximize) #viewerContent::-webkit-scrollbar-thumb{background:#00000040;border-radius:3px}@media print{#anx-root{display:none!important}}";
	var styleEl = null;
	function root() {
		return document.documentElement;
	}
	function installSiteCss() {
		if (styleEl) return;
		const parent = document.head || document.documentElement;
		if (!parent) return;
		styleEl = document.createElement("style");
		styleEl.id = "anx-site-css";
		styleEl.setAttribute("data-anx-ui", "style");
		styleEl.textContent = site_default;
		parent.appendChild(styleEl);
	}
	function applyMobileLayout(enabled) {
		const el = root();
		if (!el) return;
		el.classList.toggle("anx-mobile", enabled);
		if (!enabled) el.classList.remove("anx-tree-open", "anx-context-open");
		try {
			window.dispatchEvent(new Event("resize"));
		} catch {}
	}
	function setTreeOpen(open) {
		const el = root();
		if (!el) return;
		el.classList.toggle("anx-tree-open", open);
		if (open) el.classList.remove("anx-context-open");
	}
	function isTreeOpen() {
		return root()?.classList.contains("anx-tree-open") ?? false;
	}
	function toggleTree() {
		const next = !isTreeOpen();
		setTreeOpen(next);
		return next;
	}
	function setContextOpen(open) {
		const el = root();
		if (!el) return;
		el.classList.toggle("anx-context-open", open);
		if (open) el.classList.remove("anx-tree-open");
	}
	function isContextOpen() {
		return root()?.classList.contains("anx-context-open") ?? false;
	}
	function toggleContext() {
		const next = !isContextOpen();
		setContextOpen(next);
		return next;
	}
	function closeDrawers() {
		const el = root();
		if (!el) return;
		el.classList.remove("anx-tree-open", "anx-context-open");
	}
	function setJoyActive(active) {
		const el = root();
		if (!el) return;
		el.classList.toggle("anx-joy-active", active);
	}
	function setImageOpen(open) {
		const el = root();
		if (!el) return;
		el.classList.toggle("anx-image-open", open);
		try {
			window.dispatchEvent(new Event("resize"));
		} catch {}
	}
	function setSearchDetailMode(open) {
		root()?.classList.toggle("anx-search-detail", open);
	}
	function setSearchResultsOpen(open) {
		root()?.classList.toggle("anx-search-results-open", open);
	}
	function mobileViewport(scale) {
		const value = scale === 1 ? "1" : String(scale);
		return `width=device-width, initial-scale=${value}, minimum-scale=${value}, maximum-scale=5, user-scalable=yes, viewport-fit=cover`;
	}
	var DESKTOP_VIEWPORT = "width=1024, initial-scale=1";
	var viewportObserver = null;
	var viewportContentStr = mobileViewport(1);
	function viewportContent() {
		return viewportContentStr;
	}
	function applyViewportMeta() {
		const content = viewportContent();
		const metas = Array.from(document.querySelectorAll("meta[name=\"viewport\"]"));
		if (!metas.length) {
			const meta = document.createElement("meta");
			meta.name = "viewport";
			meta.content = content;
			(document.head || document.documentElement).appendChild(meta);
			return;
		}
		for (const meta of metas) if (meta.getAttribute("content") !== content) meta.setAttribute("content", content);
	}
	function readViewport() {
		const vv = window.visualViewport;
		if (vv) return {
			left: vv.offsetLeft,
			top: vv.offsetTop,
			width: vv.width,
			height: vv.height,
			scale: vv.scale || 1
		};
		return {
			left: 0,
			top: 0,
			width: window.innerWidth,
			height: window.innerHeight,
			scale: 1
		};
	}
	function watchViewport(callback) {
		let frame = 0;
		const emit = () => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				callback(readViewport());
			});
		};
		const vv = window.visualViewport;
		vv?.addEventListener("resize", emit);
		vv?.addEventListener("scroll", emit);
		window.addEventListener("resize", emit);
		window.addEventListener("orientationchange", emit);
		return () => {
			if (frame) cancelAnimationFrame(frame);
			vv?.removeEventListener("resize", emit);
			vv?.removeEventListener("scroll", emit);
			window.removeEventListener("resize", emit);
			window.removeEventListener("orientationchange", emit);
		};
	}
	function installViewportMeta(mobile, scale = 1) {
		viewportContentStr = mobile ? mobileViewport(scale) : DESKTOP_VIEWPORT;
		applyViewportMeta();
		if (viewportObserver) return;
		viewportObserver = new MutationObserver(() => applyViewportMeta());
		viewportObserver.observe(document.documentElement, {
			childList: true,
			subtree: true
		});
		const stop = () => {
			applyViewportMeta();
			viewportObserver?.disconnect();
			viewportObserver = null;
		};
		if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", stop, { once: true });
		else setTimeout(stop, 0);
	}
	function getFocusPoint(rect) {
		return {
			x: rect.left + rect.width / 2,
			y: rect.top + rect.height / 2
		};
	}
	var ARM_TTL = 3e3;
	var FOLLOW_TIMEOUT = 6e3;
	var FOLLOW_INTERVAL = 50;
	var CLICK_WAIT = 260;
	var SUPPRESS_MS$1 = 500;
	var TAP_SLOP$1 = 12;
	var NEAR = 30;
	var REPLACEMENT = "a[href], a[ng-href], .link-anchor";
	var HIJACKS_CLICKS$1 = /ipad|iphone|ipod|android/i.test(navigator.userAgent);
	var following = null;
	var waiting = null;
	var suppress = null;
	function adnsLinkOf(target) {
		if (!(target instanceof Element)) return null;
		return target.closest("adns-link");
	}
	function armLink(link) {
		if (Number(link.dataset.anxArmUntil ?? 0) > performance.now()) return;
		link.dispatchEvent(new MouseEvent("mouseover", {
			bubbles: true,
			cancelable: true,
			view: window
		}));
	}
	function inside(rect, x, y) {
		return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
	}
	function near(x, y, px, py) {
		return Math.abs(x - px) <= NEAR && Math.abs(y - py) <= NEAR;
	}
	function aim(link, x, y) {
		const rect = link.getBoundingClientRect();
		if (rect.width === 0 && rect.height === 0) return {
			x,
			y
		};
		return inside(rect, x, y) ? {
			x,
			y
		} : {
			x: rect.left + rect.width / 2,
			y: rect.top + rect.height / 2
		};
	}
	function stopFollowing() {
		if (following) window.clearInterval(following.timer);
		following = null;
	}
	function stopWaiting() {
		if (waiting) window.clearTimeout(waiting.timer);
		waiting = null;
	}
	function clickReplacement(x, y) {
		const replacement = document.elementFromPoint(x, y)?.closest(REPLACEMENT);
		if (!replacement) return;
		replacement.click();
		suppress = {
			rect: replacement.getBoundingClientRect(),
			until: performance.now() + SUPPRESS_MS$1
		};
	}
	function followLink(link, x, y, onTimeout) {
		const point = aim(link, x, y);
		armLink(link);
		if (!link.isConnected) {
			stopWaiting();
			if (HIJACKS_CLICKS$1) {
				clickReplacement(point.x, point.y);
				return;
			}
			waiting = {
				x: point.x,
				y: point.y,
				timer: window.setTimeout(() => {
					waiting = null;
					clickReplacement(point.x, point.y);
				}, CLICK_WAIT)
			};
			return;
		}
		if (following?.link === link) return;
		stopFollowing();
		const started = performance.now();
		following = {
			link,
			timer: window.setInterval(() => {
				if (link.isConnected) {
					if (performance.now() - started < FOLLOW_TIMEOUT) return;
					stopFollowing();
					onTimeout?.();
					return;
				}
				stopFollowing();
				clickReplacement(point.x, point.y);
			}, FOLLOW_INTERVAL)
		};
	}
	function openAdnsLink(link) {
		const adns = link.closest("adns-link");
		if (!adns) {
			link.click();
			return;
		}
		const rect = adns.getBoundingClientRect();
		followLink(adns, rect.left + rect.width / 2, rect.top + rect.height / 2);
	}
	function installLinkFollow(onTimeout) {
		let pending = null;
		const isMobile = () => document.documentElement.classList.contains("anx-mobile");
		const onMouseOver = (event) => {
			if (!isMobile()) return;
			const link = adnsLinkOf(event.target);
			if (!link) return;
			if (Number(link.dataset.anxArmUntil ?? 0) > performance.now()) {
				event.stopImmediatePropagation();
				event.stopPropagation();
				return;
			}
			link.dataset.anxArmUntil = String(performance.now() + ARM_TTL);
		};
		const onPointerDown = (event) => {
			if (!isMobile()) return;
			const link = adnsLinkOf(event.target);
			pending = link ? {
				link,
				x: event.clientX,
				y: event.clientY,
				time: performance.now()
			} : null;
			if (link) armLink(link);
		};
		const onPointerUp = (event) => {
			if (!isMobile()) return;
			const tap = pending;
			pending = null;
			if (!tap) return;
			if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP$1) return;
			if (performance.now() - tap.time > 1500) return;
			followLink(tap.link, tap.x, tap.y, onTimeout);
		};
		const onClick = (event) => {
			if (!isMobile()) return;
			const target = event.target instanceof Element ? event.target : null;
			if (waiting && target?.closest(REPLACEMENT) && near(waiting.x, waiting.y, event.clientX, event.clientY)) stopWaiting();
			if (suppress && event.isTrusted && performance.now() < suppress.until && inside(suppress.rect, event.clientX, event.clientY)) {
				suppress = null;
				event.preventDefault();
				event.stopImmediatePropagation();
				return;
			}
			const hit = adnsLinkOf(target);
			if (hit) followLink(hit, event.clientX, event.clientY, onTimeout);
		};
		const onCancel = () => {
			pending = null;
		};
		document.addEventListener("mouseover", onMouseOver, true);
		document.addEventListener("pointerdown", onPointerDown, true);
		document.addEventListener("pointerup", onPointerUp, true);
		document.addEventListener("pointercancel", onCancel, true);
		document.addEventListener("click", onClick, true);
		return () => {
			document.removeEventListener("mouseover", onMouseOver, true);
			document.removeEventListener("pointerdown", onPointerDown, true);
			document.removeEventListener("pointerup", onPointerUp, true);
			document.removeEventListener("pointercancel", onCancel, true);
			document.removeEventListener("click", onClick, true);
			stopFollowing();
			stopWaiting();
			suppress = null;
			pending = null;
		};
	}
	var DOCK_FLAG = "data-anx-docked";
	function isVisible(el) {
		if (!el.isConnected) return false;
		const cs = getComputedStyle(el);
		if (cs.display === "none" || cs.visibility === "hidden") return false;
		if (Number(cs.opacity || "1") === 0) return false;
		const rect = el.getBoundingClientRect();
		return rect.width >= 1 && rect.height >= 1;
	}
	function visibleDialogs() {
		return Array.from(document.querySelectorAll("md-dialog")).filter((el) => {
			if (el.closest("#linksContent")) return false;
			if (!isVisible(el)) return false;
			const rect = el.getBoundingClientRect();
			return rect.width >= 140 && rect.height >= 48;
		});
	}
	function topDialog() {
		const list = visibleDialogs();
		return list.length ? list[list.length - 1] : null;
	}
	function hasVisibleDialog() {
		return visibleDialogs().length > 0;
	}
	var SITE_OVERLAY_SELECTOR = [
		".md-select-backdrop",
		".md-dialog-backdrop",
		".md-menu-backdrop",
		".md-select-menu-container",
		".md-autocomplete-suggestions-container",
		".md-open-menu-container"
	].join(",");
	function hasSiteOverlay() {
		return Array.from(document.querySelectorAll(SITE_OVERLAY_SELECTOR)).some(isVisible);
	}
	function looksLikeCloseButton(button) {
		const text = (button.innerText || "").trim();
		const aria = (button.getAttribute("aria-label") || "").trim();
		return /^(close|关闭|cancel|dismiss|ok|确定)$/i.test(text) || /close|关闭/i.test(aria);
	}
	function tryCloseDialog(dialog) {
		const buttons = Array.from(dialog.querySelectorAll("button"));
		const closeButton = buttons.find(looksLikeCloseButton) ?? buttons.find((button) => /hide\s*\(/i.test(button.getAttribute("ng-click") || ""));
		if (closeButton && isVisible(closeButton)) {
			closeButton.click();
			return true;
		}
		const angular = window.angular;
		if (angular) try {
			const scope = angular.element(dialog).scope?.();
			const hide = scope?.hide;
			if (typeof hide === "function") {
				hide.call(scope);
				return true;
			}
		} catch {}
		const escape = new KeyboardEvent("keydown", {
			key: "Escape",
			code: "Escape",
			bubbles: true,
			cancelable: true
		});
		try {
			Object.defineProperty(escape, "keyCode", { get: () => 27 });
			Object.defineProperty(escape, "which", { get: () => 27 });
		} catch {}
		dialog.dispatchEvent(escape);
		document.dispatchEvent(escape);
		const backdrop = document.querySelector(".md-dialog-backdrop");
		if (backdrop) {
			backdrop.click();
			return true;
		}
		return false;
	}
	function closeVisibleDialogs(max = 6) {
		let closed = 0;
		for (const dialog of visibleDialogs().slice(-max)) try {
			if (tryCloseDialog(dialog)) closed++;
		} catch {}
		return closed;
	}
	function installDialogRowTap() {
		const onClick = (event) => {
			if (!document.documentElement.classList.contains("anx-mobile")) return;
			const target = event.target instanceof Element ? event.target : null;
			if (!target) return;
			const row = target.closest("md-dialog tr");
			if (!row) return;
			const interactive = target.closest("adns-link, a, button, [ng-click], .applic");
			if (interactive && row.contains(interactive)) return;
			const link = row.querySelector("adns-link .link, adns-link a, a");
			if (!link) return;
			event.preventDefault();
			event.stopPropagation();
			openAdnsLink(link);
		};
		document.addEventListener("click", onClick, true);
		return () => document.removeEventListener("click", onClick, true);
	}
	function dockDialogs(rect = readViewport()) {
		if (!document.documentElement.classList.contains("anx-mobile")) return;
		const maxWidth = Math.max(180, rect.width - 16);
		const maxHeight = Math.max(180, rect.height - 16);
		for (const dialog of visibleDialogs()) {
			dialog.setAttribute(DOCK_FLAG, "1");
			dialog.style.setProperty("position", "fixed", "important");
			dialog.style.setProperty("left", `${rect.left + rect.width / 2}px`, "important");
			dialog.style.setProperty("top", `${rect.top + rect.height / 2}px`, "important");
			dialog.style.setProperty("transform", "translate(-50%, -50%)", "important");
			dialog.style.setProperty("width", `${maxWidth}px`, "important");
			dialog.style.setProperty("max-width", `${maxWidth}px`, "important");
			dialog.style.setProperty("max-height", `${maxHeight}px`, "important");
			const content = dialog.querySelector("md-dialog-content");
			if (content) {
				content.style.setProperty("overflow", "auto", "important");
				content.style.setProperty("max-height", `${Math.max(120, maxHeight - 64)}px`, "important");
				content.style.setProperty("-webkit-overflow-scrolling", "touch");
			}
		}
	}
	function undockDialogs() {
		for (const dialog of document.querySelectorAll(`[${DOCK_FLAG}]`)) {
			dialog.removeAttribute(DOCK_FLAG);
			for (const prop of [
				"position",
				"left",
				"top",
				"transform",
				"width",
				"max-width",
				"max-height"
			]) dialog.style.removeProperty(prop);
			const content = dialog.querySelector("md-dialog-content");
			if (content) {
				content.style.removeProperty("overflow");
				content.style.removeProperty("max-height");
			}
		}
	}
	function installDialogWatcher(onChange) {
		let last = false;
		let lastOverlay = false;
		let frame = 0;
		const check = () => {
			frame = 0;
			const has = hasVisibleDialog();
			const overlay = hasSiteOverlay();
			dockDialogs();
			if (has !== last || overlay !== lastOverlay) {
				last = has;
				lastOverlay = overlay;
				onChange(has, overlay);
			}
		};
		const schedule = () => {
			if (frame) return;
			frame = requestAnimationFrame(check);
		};
		const observer = new MutationObserver(schedule);
		observer.observe(document.documentElement, {
			childList: true,
			subtree: true
		});
		const vv = window.visualViewport;
		vv?.addEventListener("resize", schedule);
		vv?.addEventListener("scroll", schedule);
		window.addEventListener("resize", schedule);
		window.addEventListener("orientationchange", schedule);
		const interval = window.setInterval(check, 800);
		schedule();
		return () => {
			observer.disconnect();
			window.clearInterval(interval);
			if (frame) cancelAnimationFrame(frame);
			vv?.removeEventListener("resize", schedule);
			vv?.removeEventListener("scroll", schedule);
			window.removeEventListener("resize", schedule);
			window.removeEventListener("orientationchange", schedule);
		};
	}
	function refitDialogs() {
		if (!topDialog()) return false;
		dockDialogs();
		return true;
	}
	function pageWindow() {
		try {
			const unsafe = globalThis.unsafeWindow;
			if (unsafe) return unsafe;
		} catch {}
		return window;
	}
	function pageAngular() {
		try {
			if (localStorage.getItem("anx:no-angular") === "1") return void 0;
		} catch {}
		return pageWindow().angular;
	}
	var MOVE_SLOP$2 = 8;
	function parseMatrix$1(value) {
		if (!value) return {
			a: 1,
			b: 0,
			c: 0,
			d: 1,
			e: 0,
			f: 0
		};
		const matrix = /matrix\(\s*([^)]+)\)/.exec(value);
		if (matrix) {
			const v = matrix[1].split(",").map((n) => Number(n.trim()));
			if (v.length >= 6 && v.every((n) => Number.isFinite(n))) return {
				a: v[0],
				b: v[1],
				c: v[2],
				d: v[3],
				e: v[4],
				f: v[5]
			};
		}
		const translate = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/.exec(value);
		if (translate) return {
			a: 1,
			b: 0,
			c: 0,
			d: 1,
			e: Number(translate[1]),
			f: Number(translate[2])
		};
		return {
			a: 1,
			b: 0,
			c: 0,
			d: 1,
			e: 0,
			f: 0
		};
	}
	function mainGroupNode(panel) {
		const svg = panel.querySelector("#main-svg") ?? panel.querySelector("svg");
		if (!svg) return null;
		return svg.querySelector("g[transform]") ?? svg.querySelector("g");
	}
	function domGroup(panel) {
		const node = mainGroupNode(panel);
		if (!node) return null;
		const transform = ((value) => {
			if (typeof value === "string") {
				node.setAttribute("transform", value);
				return;
			}
			const local = node.getAttribute("transform") ?? "";
			return {
				local,
				localMatrix: parseMatrix$1(local)
			};
		});
		return {
			node,
			transform
		};
	}
	function holderOf(panel) {
		try {
			const ctrl = pageAngular()?.element(panel).isolateScope?.()?.holderCtrl;
			if (ctrl?.mainGroup) return ctrl;
		} catch {}
		const group = domGroup(panel);
		return group ? { mainGroup: group } : null;
	}
	function panelOf(target) {
		if (!(target instanceof Element)) return null;
		if (!document.documentElement.classList.contains("anx-mobile")) return null;
		if (target.closest("#toolbar, button, a, #panel, #zoom-indic, .panel")) return null;
		return target.closest("adns-illustration-deux-dimension");
	}
	function sessionFor(panel) {
		const ctrl = holderOf(panel);
		if (!ctrl?.mainGroup) return null;
		try {
			return {
				panel,
				ctrl,
				base: { ...ctrl.mainGroup.transform().localMatrix },
				dx: 0,
				dy: 0
			};
		} catch {
			return null;
		}
	}
	function illustrationSessionAtPoint(x, y) {
		if (!document.documentElement.classList.contains("anx-mobile")) return null;
		const el = document.elementFromPoint(x, y);
		if (!(el instanceof Element)) return null;
		const panel = el.closest("adns-illustration-deux-dimension");
		return panel ? sessionFor(panel) : null;
	}
	function resetIllustrationAtPoint(x, y) {
		if (!document.documentElement.classList.contains("anx-mobile")) return false;
		const el = document.elementFromPoint(x, y);
		if (!(el instanceof Element)) return false;
		const fit = el.closest("adns-illustration-panel")?.querySelector("#fit-to-window-button");
		if (!fit) return false;
		fit.click();
		return true;
	}
	function moveIllustrationSession(session, dx, dy) {
		if (!session) return;
		session.dx = dx;
		session.dy = dy;
		try {
			const { a, b, c, d, e, f } = session.base;
			session.ctrl.mainGroup?.node.setAttribute("transform", `matrix(${a},${b},${c},${d},${e + dx},${f + dy})`);
		} catch {}
	}
	function endIllustrationSession(session) {
		if (!session) return;
		try {
			if (session.ctrl.mainMatrix) {
				const local = session.ctrl.mainGroup?.transform().localMatrix;
				if (local) {
					session.ctrl.mainMatrix.e = local.e;
					session.ctrl.mainMatrix.f = local.f;
				}
				const ctrl = session.ctrl;
				window.setTimeout(() => {
					ctrl.stopZoom = false;
				}, 0);
			} else session.ctrl.mainGroup?.node.dispatchEvent(new Event("touchend", { bubbles: true }));
		} catch {}
	}
	function installIllustrationPan() {
		let session = null;
		let pointerId = -1;
		let startX = 0;
		let startY = 0;
		let pendingX = 0;
		let pendingY = 0;
		let moved = false;
		let frame = 0;
		let finishing = false;
		const flush = () => {
			frame = 0;
			moveIllustrationSession(session, pendingX - startX, pendingY - startY);
		};
		const stop = (suppressClick) => {
			if (frame) {
				cancelAnimationFrame(frame);
				frame = 0;
				moveIllustrationSession(session, pendingX - startX, pendingY - startY);
			}
			if (!finishing) {
				finishing = true;
				endIllustrationSession(session);
				finishing = false;
			}
			if (moved && suppressClick) {
				const swallow = (event) => {
					event.preventDefault();
					event.stopImmediatePropagation();
				};
				window.addEventListener("click", swallow, true);
				window.setTimeout(() => window.removeEventListener("click", swallow, true), 350);
			}
			session = null;
			moved = false;
			pointerId = -1;
		};
		const onDown = (event) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			if (session) {
				stop(false);
				return;
			}
			const panel = panelOf(event.target);
			if (!panel) return;
			const next = sessionFor(panel);
			if (!next) return;
			session = next;
			pointerId = event.pointerId;
			startX = pendingX = event.clientX;
			startY = pendingY = event.clientY;
			moved = false;
		};
		const onMove = (event) => {
			if (!session || event.pointerId !== pointerId) return;
			pendingX = event.clientX;
			pendingY = event.clientY;
			if (!moved) {
				if (Math.hypot(pendingX - startX, pendingY - startY) < MOVE_SLOP$2) return;
				moved = true;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			if (!frame) frame = requestAnimationFrame(flush);
		};
		const onUp = (event) => {
			if (!session || event.pointerId !== pointerId) return;
			if (moved) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
			stop(moved);
		};
		const onCancel = (event) => {
			if (!session || event.pointerId !== pointerId) return;
			stop(false);
		};
		window.addEventListener("pointerdown", onDown, true);
		window.addEventListener("pointermove", onMove, {
			capture: true,
			passive: false
		});
		window.addEventListener("pointerup", onUp, true);
		window.addEventListener("pointercancel", onCancel, true);
		return () => {
			window.removeEventListener("pointerdown", onDown, true);
			window.removeEventListener("pointermove", onMove, true);
			window.removeEventListener("pointerup", onUp, true);
			window.removeEventListener("pointercancel", onCancel, true);
			if (frame) cancelAnimationFrame(frame);
			frame = 0;
			session = null;
		};
	}
	function canScroll(el, axis) {
		if (!(el instanceof HTMLElement)) return false;
		const cs = getComputedStyle(el);
		if (axis === "y") {
			if (!/(auto|scroll|overlay|hidden)/.test(cs.overflowY)) return false;
			return el.clientHeight > 24 && el.scrollHeight - el.clientHeight > 2;
		}
		if (!/(auto|scroll|overlay|hidden)/.test(cs.overflowX)) return false;
		return el.clientWidth > 24 && el.scrollWidth - el.clientWidth > 2;
	}
	function parentOf(el) {
		if (!el) return null;
		if (el.parentElement) return el.parentElement;
		const root = el.getRootNode();
		if (root instanceof ShadowRoot && root.host) return root.host;
		return null;
	}
	function nearestScrollable(start, vector) {
		const dominantY = Math.abs(vector.y) >= Math.abs(vector.x);
		let fallback = null;
		let el = start;
		while (el && el !== document.documentElement) {
			if (el.id === "anx-root") break;
			const y = canScroll(el, "y");
			const x = canScroll(el, "x");
			if (dominantY && y || !dominantY && x) return el;
			if (!fallback && (y || x)) fallback = el;
			el = parentOf(el);
		}
		return fallback;
	}
	function hitTest(rect) {
		const focus = getFocusPoint(rect);
		const el = document.elementFromPoint(focus.x, focus.y);
		if (!el) return null;
		if (el.id === "anx-root") return null;
		return el;
	}
	function resolveScrollTarget(rect, vector) {
		const dialog = topDialog();
		if (dialog) {
			const content = dialog.querySelector("md-dialog-content");
			if (content && canScroll(content, "y")) return content;
			if (content && canScroll(content, "x")) return content;
			const inner = nearestScrollable(content ?? dialog, vector);
			if (inner) return inner;
			if (canScroll(dialog, "y") || canScroll(dialog, "x")) return dialog;
		}
		const near = nearestScrollable(hitTest(rect), vector);
		if (near) return near;
		const viewer = document.getElementById("viewerContent");
		if (viewer && (canScroll(viewer, "y") || canScroll(viewer, "x"))) return viewer;
		const scrolling = document.scrollingElement;
		if (scrolling instanceof HTMLElement) return scrolling;
		return null;
	}
	function scrollBy(el, dx, dy) {
		const beforeX = el.scrollLeft;
		const beforeY = el.scrollTop;
		el.scrollLeft = beforeX + dx;
		el.scrollTop = beforeY + dy;
		return Math.abs(el.scrollLeft - beforeX) > .1 || Math.abs(el.scrollTop - beforeY) > .1;
	}
	function dispatchWheel(rect, vector, amount = 80) {
		const focus = getFocusPoint(rect);
		const el = document.elementFromPoint(focus.x, focus.y);
		if (!el || el.id === "anx-root") return;
		const ev = new WheelEvent("wheel", {
			deltaX: vector.x * amount,
			deltaY: vector.y * amount,
			clientX: focus.x,
			clientY: focus.y,
			bubbles: true,
			cancelable: true,
			composed: true
		});
		el.dispatchEvent(ev);
	}
	var ScrollEngine = class {
		constructor() {
			_defineProperty(this, "raf", 0);
			_defineProperty(this, "last", 0);
			_defineProperty(this, "target", null);
			_defineProperty(this, "targetAt", 0);
			_defineProperty(this, "illus", null);
			_defineProperty(this, "illusAt", 0);
			_defineProperty(this, "stillMs", 0);
			_defineProperty(this, "wheelTick", 0);
			_defineProperty(this, "getVector", () => ({
				x: 0,
				y: 0
			}));
			_defineProperty(this, "options", {
				speed: 1,
				mode: "scroll",
				wheelFallback: false
			});
			_defineProperty(this, "tick", (now) => {
				if (!this.raf) return;
				const vector = this.getVector();
				const magnitude = Math.hypot(vector.x, vector.y);
				if (magnitude < .06) {
					this.last = now;
					this.raf = requestAnimationFrame(this.tick);
					return;
				}
				const rect = readViewport();
				const focus = getFocusPoint(rect);
				if (!this.illus || now - this.illusAt > 700) {
					const next = illustrationSessionAtPoint(focus.x, focus.y);
					if (next) {
						if (!this.illus) this.illus = next;
						this.illusAt = now;
					} else if (this.illus) {
						endIllustrationSession(this.illus);
						this.illus = null;
					}
				}
				const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1e3));
				this.last = now;
				const speed = 1080 * this.options.speed * Math.pow(Math.min(1, magnitude), 1.55);
				const dx = vector.x / magnitude * speed * dt;
				const dy = vector.y / magnitude * speed * dt;
				if (this.illus) {
					this.illus.dx -= dx;
					this.illus.dy -= dy;
					moveIllustrationSession(this.illus, this.illus.dx, this.illus.dy);
					this.raf = requestAnimationFrame(this.tick);
					return;
				}
				if (!this.target || now - this.targetAt > 700 || !this.target.isConnected) {
					this.target = resolveScrollTarget(rect, vector);
					this.targetAt = now;
				}
				if (!this.target) {
					this.raf = requestAnimationFrame(this.tick);
					return;
				}
				const moved = scrollBy(this.target, dx, dy);
				this.stillMs = moved ? 0 : this.stillMs + dt * 1e3;
				if (this.stillMs > 180 && this.options.wheelFallback) {
					this.wheelTick++;
					if (this.wheelTick % 3 === 0) dispatchWheel(rect, vector);
				}
				this.raf = requestAnimationFrame(this.tick);
			});
		}
		start(getVector, options) {
			this.stop();
			this.getVector = getVector;
			this.options = options;
			this.last = performance.now();
			this.target = null;
			this.illus = null;
			this.illusAt = 0;
			this.stillMs = 0;
			setJoyActive(true);
			this.raf = requestAnimationFrame(this.tick);
		}
		update(options) {
			this.options = options;
		}
		stop() {
			if (this.raf) cancelAnimationFrame(this.raf);
			this.raf = 0;
			this.target = null;
			endIllustrationSession(this.illus);
			this.illus = null;
			this.stillMs = 0;
			setJoyActive(false);
		}
	};
	function pointerEvent(type, el, x, y, pointerId) {
		return new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			composed: true,
			clientX: x,
			clientY: y,
			pointerId,
			pointerType: "touch",
			isPrimary: true,
			button: type === "pointerup" || type === "pointercancel" ? 0 : 0,
			buttons: type === "pointerup" || type === "pointercancel" ? 0 : 1,
			pressure: type === "pointerup" ? 0 : .5
		});
	}
	var DragEngine = class {
		constructor() {
			_defineProperty(this, "raf", 0);
			_defineProperty(this, "last", 0);
			_defineProperty(this, "el", null);
			_defineProperty(this, "illus", null);
			_defineProperty(this, "pointerId", 7);
			_defineProperty(this, "x", 0);
			_defineProperty(this, "y", 0);
			_defineProperty(this, "rect", readViewport());
			_defineProperty(this, "getVector", () => ({
				x: 0,
				y: 0
			}));
			_defineProperty(this, "tick", (now) => {
				if (!this.raf) return;
				if (!this.el && !this.illus) return;
				const vector = this.getVector();
				const magnitude = Math.hypot(vector.x, vector.y);
				if (magnitude < .06) {
					this.last = now;
					this.raf = requestAnimationFrame(this.tick);
					return;
				}
				const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1e3));
				this.last = now;
				const speed = 420 * Math.min(1, magnitude);
				if (this.illus) {
					this.illus.dx -= vector.x * speed * dt;
					this.illus.dy -= vector.y * speed * dt;
					moveIllustrationSession(this.illus, this.illus.dx, this.illus.dy);
					this.last = now;
					this.raf = requestAnimationFrame(this.tick);
					return;
				}
				if (!this.el) return;
				this.x = clamp$1(this.x + vector.x * speed * dt, this.rect.left + 4, this.rect.left + this.rect.width - 4);
				this.y = clamp$1(this.y + vector.y * speed * dt, this.rect.top + 4, this.rect.top + this.rect.height - 4);
				this.el.dispatchEvent(pointerEvent("pointermove", this.el, this.x, this.y, this.pointerId));
				this.raf = requestAnimationFrame(this.tick);
			});
		}
		start(getVector, _options) {
			this.stop();
			this.getVector = getVector;
			this.rect = readViewport();
			const focus = getFocusPoint(this.rect);
			const el = document.elementFromPoint(focus.x, focus.y);
			if (!el || el.id === "anx-root") return;
			const illus = illustrationSessionAtPoint(focus.x, focus.y);
			if (illus) {
				this.illus = illus;
				this.x = focus.x;
				this.y = focus.y;
				this.last = performance.now();
				setJoyActive(true);
				this.raf = requestAnimationFrame(this.tick);
				return;
			}
			this.el = el;
			this.x = focus.x;
			this.y = focus.y;
			this.last = performance.now();
			setJoyActive(true);
			el.dispatchEvent(pointerEvent("pointerdown", el, this.x, this.y, this.pointerId));
			this.raf = requestAnimationFrame(this.tick);
		}
		update(_options) {}
		stop() {
			if (this.raf) cancelAnimationFrame(this.raf);
			this.raf = 0;
			endIllustrationSession(this.illus);
			this.illus = null;
			if (this.el) {
				this.el.dispatchEvent(pointerEvent("pointerup", this.el, this.x, this.y, this.pointerId));
				this.el = null;
				this.suppressClick();
			}
			setJoyActive(false);
		}
		suppressClick() {
			const suppress = (event) => {
				event.preventDefault();
				event.stopPropagation();
			};
			document.addEventListener("click", suppress, true);
			window.setTimeout(() => document.removeEventListener("click", suppress, true), 380);
		}
	};
	function clamp$1(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}
	var JoyEngine = class {
		constructor() {
			_defineProperty(this, "scroll", new ScrollEngine());
			_defineProperty(this, "drag", new DragEngine());
			_defineProperty(this, "current", this.scroll);
			_defineProperty(this, "active", false);
		}
		start(getVector, options) {
			this.stop();
			this.active = true;
			this.current = options.mode === "drag" ? this.drag : this.scroll;
			this.current.start(getVector, options);
		}
		update(options) {
			this.current.update(options);
		}
		stop() {
			this.scroll.stop();
			this.drag.stop();
			this.active = false;
		}
		get isActive() {
			return this.active;
		}
	};
	var _tmpl$$12 = template(`<div class=anx-joy><div><svg class=anx-tether viewBox="-48 -48 96 96"aria-hidden=true><line x1=0 y1=0></line></svg><div class=anx-ring></div></div><div role=button tabindex=0 aria-label=悬浮摇杆：按住并拖动来滚动页面><svg viewBox="0 0 24 24"width=18 height=18 aria-hidden=true><path fill=currentColor d="M12 2.6 15.1 6H13v4h4V7.9l3.4 3.1-3.4 3.1V12h-4v4h2.1L12 19.4 8.9 16H11v-4H7v2.1L3.6 11 7 7.9V10h4V6H8.9L12 2.6Z">`);
	var _tmpl$2$6 = template(`<button type=button class="absolute -top-[5px] -right-[5px] flex h-[24px] w-[24px] items-center justify-center rounded-full border border-white/70 bg-[#ffab40] text-[#12233a] shadow-[0_2px_8px_rgba(0,0,0,.35)] pointer-events-auto touch-manipulation"aria-label="打开 AirNavX 增强设置"><svg viewBox="0 0 24 24"width=12 height=12 aria-hidden=true><path fill=currentColor d="M19.4 13a7.7 7.7 0 0 0 .1-1 7.7 7.7 0 0 0-.1-1l2-1.6-1.9-3.3-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3h-3.8l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.4-1L4.8 8.9 6.8 10.5a7.7 7.7 0 0 0-.1 1 7.7 7.7 0 0 0 .1 1l-2 1.6 1.9 3.3 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.6H15l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.4 1 1.9-3.3-2-1.6ZM13.1 15.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Z">`);
	var PUCK = 40;
	var MARGIN = 14;
	var DRAG_RADIUS = 28;
	var DOCK_WIDTH = 64;
	function Joystick(props) {
		const engine = new JoyEngine();
		const [active, setActive] = createSignal(false);
		const [vx, setVx] = createSignal(0);
		const [vy, setVy] = createSignal(0);
		const [baseShift, setBaseShift] = createSignal({
			x: 0,
			y: 0
		});
		let hostEl;
		let pointerId = -1;
		let baseCenter = {
			x: 0,
			y: 0
		};
		let current = {
			x: 0,
			y: 0
		};
		let downAt = 0;
		let downX = 0;
		let downY = 0;
		let moved = false;
		let lastTapAt = 0;
		let lastTapX = 0;
		let lastTapY = 0;
		const position = () => {
			const vv = props.vv;
			const configured = props.settings.corner;
			if (props.imageMode && (configured === "br" || configured === "bl")) return {
				left: `${vv.left + vv.width - PUCK - MARGIN}px`,
				top: `${vv.top + vv.height - PUCK - MARGIN - 8 - 54}px`
			};
			const corner = configured;
			const left = corner === "bl" ? vv.left + MARGIN + (props.dockLeft ? DOCK_WIDTH : 0) : corner === "tl" ? vv.left + MARGIN : vv.left + vv.width - PUCK - MARGIN;
			const lift = corner === "tl" || corner === "tr" ? 0 : props.lift;
			const top = corner === "tl" || corner === "tr" ? vv.top + MARGIN + 8 : vv.top + vv.height - PUCK - MARGIN - 8 - lift;
			return {
				left: `${left}px`,
				top: `${top}px`
			};
		};
		const puckTransform = () => `translate(${vx() * DRAG_RADIUS}px, ${vy() * DRAG_RADIUS}px) scale(${active() ? 1.03 : 1})`;
		const tetherX = () => vx() * DRAG_RADIUS - baseShift().x;
		const tetherY = () => vy() * DRAG_RADIUS - baseShift().y;
		const options = () => ({
			speed: props.settings.speed,
			mode: props.settings.mode,
			wheelFallback: props.settings.wheelFallback
		});
		createEffect(() => options(), (opts) => {
			engine.update(opts);
		});
		onCleanup(() => engine.stop());
		const readPointer = (event) => {
			const dx = (event.clientX - baseCenter.x) / DRAG_RADIUS;
			const dy = (event.clientY - baseCenter.y) / DRAG_RADIUS;
			const length = Math.hypot(dx, dy);
			const nx = length > 1 ? dx / length : dx;
			const ny = length > 1 ? dy / length : dy;
			current = {
				x: nx,
				y: ny
			};
			setVx(nx);
			setVy(ny);
		};
		const onPointerDown = (event) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			event.preventDefault();
			event.stopPropagation();
			pointerId = event.pointerId;
			event.currentTarget.setPointerCapture(event.pointerId);
			downAt = performance.now();
			downX = event.clientX;
			downY = event.clientY;
			moved = false;
			const rect = hostEl?.getBoundingClientRect();
			const centerX = rect ? rect.left + rect.width / 2 : event.clientX;
			const centerY = rect ? rect.top + rect.height / 2 : event.clientY;
			setBaseShift({
				x: event.clientX - centerX,
				y: event.clientY - centerY
			});
			baseCenter = {
				x: event.clientX,
				y: event.clientY
			};
			setActive(true);
			readPointer(event);
			engine.start(() => current, options());
		};
		const onPointerMove = (event) => {
			if (!active() || event.pointerId !== pointerId) return;
			event.preventDefault();
			if (Math.hypot(event.clientX - downX, event.clientY - downY) > 12) moved = true;
			readPointer(event);
		};
		const finish = (event) => {
			if (event && event.pointerId !== pointerId) return;
			const wasTap = !!event && !moved && performance.now() - downAt < 350;
			pointerId = -1;
			setActive(false);
			setVx(0);
			setVy(0);
			setBaseShift({
				x: 0,
				y: 0
			});
			current = {
				x: 0,
				y: 0
			};
			engine.stop();
			if (wasTap && props.onRecenter) {
				const now = performance.now();
				const near = Math.hypot(lastTapX - downX, lastTapY - downY) < 40;
				if (now - lastTapAt < 360 && near) {
					lastTapAt = 0;
					props.onRecenter();
				} else {
					lastTapAt = now;
					lastTapX = downX;
					lastTapY = downY;
				}
			}
		};
		const onGear = (event) => {
			event.preventDefault();
			event.stopPropagation();
			finish();
			props.onOpenPanel();
		};
		var _el$ = _tmpl$$12();
		var _el$2 = _el$.firstChild;
		var _el$4 = _el$2.firstChild.firstChild;
		var _el$5 = _el$2.nextSibling;
		ref(() => {
			return (el) => hostEl = el;
		}, _el$);
		_el$5.addEventListener("lostpointercapture", () => finish());
		_el$5.addEventListener("pointercancel", finish);
		_el$5._$$pointerup = finish;
		_el$5._$$pointermove = onPointerMove;
		_el$5._$$pointerdown = onPointerDown;
		insert(_el$, (() => {
			var _c$ = memo(() => {
				return !!props.showGear;
			});
			return () => {
				return _c$() ? (() => {
					var _el$6 = _tmpl$2$6();
					_el$6._$$click = onGear;
					_el$6._$$pointerdown = (event) => event.stopPropagation();
					return _el$6;
				})() : props.showGear;
			};
		})(), null);
		effect(() => {
			return {
				e: readShallow(position()),
				t: `anx-base ${active() ? "active" : ""}`,
				a: `calc(50% + ${baseShift().x}px)`,
				o: `calc(50% + ${baseShift().y}px)`,
				i: tetherX(),
				n: tetherY(),
				s: `anx-puck ${active() ? "active" : ""}`,
				h: puckTransform()
			};
		}, ({ e, t, a, o, i, n, s, h }, _p$) => {
			style(_el$, e, _p$?.e);
			className(_el$2, t, _p$?.t);
			a !== _p$?.a && setStyleProperty(_el$2, "left", a);
			o !== _p$?.o && setStyleProperty(_el$2, "top", o);
			i !== _p$?.i && setAttribute(_el$4, "x2", i);
			n !== _p$?.n && setAttribute(_el$4, "y2", n);
			className(_el$5, s, _p$?.s);
			h !== _p$?.h && setStyleProperty(_el$5, "transform", h);
		});
		return _el$;
	}
	delegateEvents([
		"pointerdown",
		"pointermove",
		"pointerup",
		"click"
	]);
	var PAGE_SCALES = [
		1,
		.9,
		.8
	];
	var DEFAULT_SETTINGS = {
		enabled: true,
		speed: 1,
		mode: "scroll",
		corner: "br",
		forceMode: "auto",
		wheelFallback: false,
		pageScale: .9,
		dockLift: 0,
		imageCloseDx: 0,
		imageCloseDy: 0
	};
	var STORAGE_KEY$1 = "anx:settings:v1";
	function loadSettings() {
		let raw;
		try {
			raw = _GM_getValue(STORAGE_KEY$1);
		} catch {}
		if (raw === void 0 || raw === null || raw === "") try {
			raw = localStorage.getItem(STORAGE_KEY$1);
		} catch {}
		let parsed = raw;
		if (typeof raw === "string") try {
			parsed = JSON.parse(raw);
		} catch {
			parsed = void 0;
		}
		if (!parsed || typeof parsed !== "object") return { ...DEFAULT_SETTINGS };
		const obj = parsed;
		return {
			...DEFAULT_SETTINGS,
			...obj,
			speed: clamp(Number(obj.speed ?? DEFAULT_SETTINGS.speed), .4, 2),
			mode: obj.mode === "drag" ? "drag" : "scroll",
			corner: [
				"br",
				"bl",
				"tr",
				"tl"
			].includes(obj.corner) ? obj.corner : "br",
			forceMode: [
				"auto",
				"mobile",
				"desktop"
			].includes(obj.forceMode) ? obj.forceMode : "auto",
			enabled: obj.enabled !== false,
			wheelFallback: obj.wheelFallback === true,
			pageScale: PAGE_SCALES.includes(Number(obj.pageScale)) ? Number(obj.pageScale) : DEFAULT_SETTINGS.pageScale,
			dockLift: clamp(Math.round(Number(obj.dockLift ?? 0)) || 0, 0, 2e3),
			imageCloseDx: clamp(Math.round(Number(obj.imageCloseDx ?? 0)) || 0, -2e3, 2e3),
			imageCloseDy: clamp(Math.round(Number(obj.imageCloseDy ?? 0)) || 0, -2e3, 2e3)
		};
	}
	function saveSettings(settings) {
		const raw = JSON.stringify(settings);
		try {
			_GM_setValue(STORAGE_KEY$1, raw);
		} catch {}
		try {
			localStorage.setItem(STORAGE_KEY$1, raw);
		} catch {}
	}
	function detectMobileDevice() {
		const ua = navigator.userAgent || "";
		if (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS|OpenHarmony|MiuiBrowser|HuaweiBrowser|HeyTapBrowser|OppoBrowser|VivoBrowser/i.test(ua)) return true;
		const touch = (navigator.maxTouchPoints || 0) > 1;
		let coarse = false;
		try {
			coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
		} catch {}
		const small = Math.min(window.screen?.width || 0, window.screen?.height || 0) <= 820;
		return touch && coarse && small;
	}
	function resolveMobileMode(settings) {
		try {
			const q = new URLSearchParams(location.search).get("anx");
			if (q === "mobile") return true;
			if (q === "desktop") return false;
		} catch {}
		if (settings.forceMode === "mobile") return true;
		if (settings.forceMode === "desktop") return false;
		return detectMobileDevice();
	}
	function clamp(value, min, max) {
		return Math.min(max, Math.max(min, value));
	}
	var UNKNOWN = {
		supported: false,
		count: 0,
		hasSession: false
	};
	async function readSessionStatus() {
		if (typeof _GM_cookie !== "function") return UNKNOWN;
		const timeout = new Promise((_, reject) => {
			window.setTimeout(() => reject(new Error("GM_cookie timeout")), 1500);
		});
		try {
			const cookies = await Promise.race([gmCookie(location.origin, _GM_cookie), timeout]);
			const names = Object.keys(cookies).filter((name) => name !== "$alldone");
			const hasSession = names.some((name) => /session|jsession|auth|access/i.test(name));
			return {
				supported: true,
				count: names.length,
				hasSession
			};
		} catch (error) {
			return {
				supported: false,
				count: 0,
				hasSession: false,
				error: String(error)
			};
		}
	}
	var _tmpl$$11 = template(`<button type=button role=switch><span class="absolute top-[3px] left-[3px] h-[21px] w-[21px] rounded-full bg-white shadow transition-transform">`);
	var _tmpl$2$5 = template(`<div class="anx-panel-backdrop fixed z-[5] pointer-events-auto"role=button tabindex=-1 aria-label=关闭设置><div class="anx-panel fixed z-[6] overflow-auto overscroll-contain rounded-2xl border border-white/15 bg-[#0d1827]/95 p-3.5 text-[13px] text-[#eef4fb] shadow-[0_20px_56px_rgba(0,0,0,.6)] backdrop-blur-xl pointer-events-auto"role=dialog aria-label="AirNavX 增强设置"><div class="sticky top-0 z-[1] -mx-3.5 -mt-3.5 mb-2.5 flex items-start justify-between gap-3 border-b border-white/10 bg-[#0d1827]/95 px-3.5 pt-3.5 pb-2.5 backdrop-blur-xl"><div><div class="text-base font-bold tracking-wide">AirNavX 增强</div><div class="mt-0.5 text-[11px] text-slate-400">悬浮摇杆 · 弹窗修复 · 移动端布局</div></div><button type=button class="h-8 w-8 shrink-0 rounded-lg bg-white/5 text-xl leading-none text-slate-400"aria-label=关闭设置>×</button></div><div class="border-t border-white/10 pt-2.5"><div class="flex items-center justify-between gap-3 py-1.5"><div><div class="text-[13.5px] font-semibold">悬浮摇杆</div><div class="mt-0.5 text-[11px] leading-snug text-slate-400">页面触摸失效时，用摇杆滚动</div></div></div><div class=py-1.5><div class="flex items-baseline justify-between gap-2.5"><div class="text-[13.5px] font-semibold">速度</div><div class="text-xs text-[#ffab40] tabular-nums">×</div></div><input class="mt-2 w-full accent-[#ffab40]"type=range min=0.4 max=2 step=0.1></div><div class=py-1.5><div class="text-[13.5px] font-semibold">模式</div><div class="mt-2 flex gap-[3px] rounded-xl border border-white/10 bg-[#0b1625] p-[3px]"><button type=button>滚动</button><button type=button>拖拽（实验）</button></div><div class="mt-1 text-[11px] leading-snug text-slate-400">滚动直接改 scrollTop，绕开页面 touch 处理；拖拽会合成 pointer 事件给图片查看器。</div></div><div class="flex items-center justify-between gap-3 py-1.5"><div><div class="text-[13.5px] font-semibold">滚轮模拟</div><div class="mt-0.5 text-[11px] leading-snug text-slate-400">目标不可滚动时向中心派发 wheel 事件</div></div></div><div class=py-1.5><div class="text-[13.5px] font-semibold">摇杆位置</div><div class="mt-2 grid grid-cols-4 gap-1"></div></div><div class=py-1.5><div class="flex items-baseline justify-between gap-2.5"><div class="text-[13.5px] font-semibold">页面大小</div><div class="text-xs text-[#ffab40] tabular-nums">%</div></div><div class="mt-2 flex gap-[3px] rounded-xl border border-white/10 bg-[#0b1625] p-[3px]"></div><div class="mt-1 text-[11px] leading-snug text-slate-400">手机系统字体偏大时把整页收小；改完会重新加载当前页。</div></div><!><!></div><div class="mt-2.5 border-t border-white/10 pt-2.5"><div class="mb-2 text-[10.5px] font-semibold tracking-[0.12em] text-slate-400 uppercase">页面操作</div><div class="grid grid-cols-2 gap-1.5"><!><button type=button class="rounded-[10px] border border-[#6d2f3a] bg-[#3a1f25] px-2 py-2 text-[12.5px] text-[#ffc9cf] disabled:opacity-40">关闭弹窗</button><button type=button class="rounded-[10px] border border-white/10 bg-[#182b42] px-2 py-2 text-[12.5px] text-[#eef4fb] disabled:opacity-40">弹窗居中</button></div><button type=button class="mt-1.5 w-full rounded-[10px] border border-[#6b4a1f] bg-[#3a2a16] px-2 py-2 text-[12.5px] text-[#ffd699]">解锁触摸（图片卡住时点一下）</button><button type=button class="mt-1.5 w-full rounded-[10px] border border-white/10 bg-[#182b42] px-2 py-2 text-[12.5px] text-[#eef4fb]"></button></div><div class="mt-2.5 border-t border-white/10 pt-2.5"><div class="mb-2 text-[10.5px] font-semibold tracking-[0.12em] text-slate-400 uppercase">状态</div><div class="flex items-center gap-2 text-[11.5px] text-slate-400"><span></span></div><div class="mt-2 text-[10.5px] text-slate-500"> · 设置自动保存`);
	var _tmpl$3$3 = template(`<button type=button>`);
	var _tmpl$4$3 = template(`<button type=button>%`);
	var _tmpl$5$3 = template(`<button type=button class="w-full rounded-[10px] border border-white/10 bg-[#182b42] px-2 py-2 text-[12.5px] text-[#eef4fb]">悬浮窗移回左下角`);
	var _tmpl$6$3 = template(`<button type=button class="mt-1.5 w-full rounded-[10px] border border-white/10 bg-[#182b42] px-2 py-2 text-[12.5px] text-[#eef4fb]">收起图片移回右下角`);
	var _tmpl$7$2 = template(`<button type=button>目录`);
	var _tmpl$8$2 = template(`<button type=button>筛选`);
	var _tmpl$9$2 = template(`<span>`);
	var _tmpl$10$2 = template(`<span class="h-2 w-2 shrink-0 rounded-full bg-[#ffb74d]">`);
	var CORNERS = [
		{
			id: "br",
			label: "右下"
		},
		{
			id: "bl",
			label: "左下"
		},
		{
			id: "tr",
			label: "右上"
		},
		{
			id: "tl",
			label: "左上"
		}
	];
	function Switch(props) {
		var _el$ = _tmpl$$11();
		var _el$2 = _el$.firstChild;
		_el$._$$click = () => props.onChange(!props.on);
		effect(() => {
			return {
				e: `relative h-[27px] w-[46px] shrink-0 rounded-full transition-colors ${props.on ? "bg-[#2f7fd8]" : "bg-[#2b3d55]"}`,
				t: props.on ? "true" : "false",
				a: props.label,
				o: props.on ? "translateX(19px)" : "translateX(0)"
			};
		}, ({ e, t, a, o }, _p$) => {
			className(_el$, e, _p$?.e);
			t !== _p$?.t && setAttribute(_el$, "aria-checked", t);
			a !== _p$?.a && setAttribute(_el$, "aria-label", a);
			o !== _p$?.o && setStyleProperty(_el$2, "transform", o);
		});
		return _el$;
	}
	function Panel(props) {
		const [session, setSession] = createSignal(null);
		onSettled(() => {
			readSessionStatus().then(setSession);
		});
		const width = () => Math.min(334, Math.max(270, props.vv.width - 20));
		const left = () => props.vv.left + (props.vv.width - width()) / 2;
		const top = () => props.vv.top + Math.max(10, props.vv.height * .08);
		const maxHeight = () => Math.max(240, props.vv.height * .78);
		var _el$3 = _tmpl$2$5();
		var _el$4 = _el$3.firstChild;
		var _el$5 = _el$4.firstChild;
		var _el$7 = _el$5.firstChild.nextSibling;
		var _el$8 = _el$5.nextSibling;
		var _el$9 = _el$8.firstChild;
		var _el$11 = _el$9.nextSibling;
		var _el$12 = _el$11.firstChild;
		var _el$14 = _el$12.firstChild.nextSibling;
		var _el$15 = _el$14.firstChild;
		var _el$16 = _el$12.nextSibling;
		var _el$17 = _el$11.nextSibling;
		var _el$20 = _el$17.firstChild.nextSibling.firstChild;
		var _el$21 = _el$20.nextSibling;
		var _el$22 = _el$17.nextSibling;
		var _el$24 = _el$22.nextSibling;
		var _el$26 = _el$24.firstChild.nextSibling;
		var _el$27 = _el$24.nextSibling;
		var _el$28 = _el$27.firstChild;
		var _el$30 = _el$28.firstChild.nextSibling;
		var _el$31 = _el$30.firstChild;
		var _el$32 = _el$28.nextSibling;
		var _el$33 = _el$27.nextSibling;
		var _el$34 = _el$33.nextSibling;
		var _el$35 = _el$8.nextSibling;
		var _el$37 = _el$35.firstChild.nextSibling;
		var _el$38 = _el$37.firstChild;
		var _el$39 = _el$38.nextSibling;
		var _el$40 = _el$39.nextSibling;
		var _el$41 = _el$37.nextSibling;
		var _el$42 = _el$41.nextSibling;
		var _el$45 = _el$35.nextSibling.firstChild.nextSibling;
		var _el$46 = _el$45.firstChild;
		var _el$47 = _el$45.nextSibling;
		var _el$48 = _el$47.firstChild;
		addEvent(_el$3, "click", props.onClose, true);
		_el$4._$$click = (event) => event.stopPropagation();
		addEvent(_el$7, "click", props.onClose, true);
		insert(_el$9, createComponent(Switch, {
			get on() {
				return props.settings.enabled;
			},
			label: "悬浮摇杆开关",
			onChange: (value) => props.update({ enabled: value })
		}), null);
		insert(_el$14, () => {
			return props.settings.speed.toFixed(1);
		}, _el$15);
		_el$16._$$input = (event) => props.update({ speed: Number(event.currentTarget.value) });
		_el$20._$$click = () => props.update({ mode: "scroll" });
		_el$21._$$click = () => props.update({ mode: "drag" });
		insert(_el$22, createComponent(Switch, {
			get on() {
				return props.settings.wheelFallback;
			},
			label: "滚轮模拟开关",
			onChange: (value) => props.update({ wheelFallback: value })
		}), null);
		insert(_el$26, createComponent(For, {
			each: CORNERS,
			children: (corner) => (() => {
				var _el$49 = _tmpl$3$3();
				_el$49._$$click = () => props.update({ corner: corner.id });
				insert(_el$49, () => {
					return corner.label;
				});
				effect(() => `rounded-lg border py-1.5 text-[11.5px] ${props.settings.corner === corner.id ? "border-transparent bg-[#2f7fd8] text-white" : "border-white/10 bg-[#0b1625] text-slate-400"}`, (_v$, _$p) => {
					className(_el$49, _v$, _$p);
				});
				return _el$49;
			})()
		}));
		insert(_el$30, () => {
			return Math.round(props.settings.pageScale * 100);
		}, _el$31);
		insert(_el$32, createComponent(For, {
			get each() {
				return [...PAGE_SCALES];
			},
			children: (scale) => (() => {
				var _el$50 = _tmpl$4$3();
				var _el$51 = _el$50.firstChild;
				_el$50._$$click = () => props.onPageScale(scale);
				insert(_el$50, () => {
					return Math.round(scale * 100);
				}, _el$51);
				effect(() => `flex-1 rounded-lg px-2 py-1.5 text-xs ${props.settings.pageScale === scale ? "bg-[#2f7fd8] text-white" : "text-slate-400"}`, (_v$, _$p) => {
					className(_el$50, _v$, _$p);
				});
				return _el$50;
			})()
		}));
		insert(_el$8, (() => {
			var _c$ = memo(() => {
				return props.settings.dockLift > 0;
			});
			return () => {
				return _c$() ? (() => {
					var _el$52 = _tmpl$5$3();
					addEvent(_el$52, "click", props.onResetDock, true);
					return _el$52;
				})() : void 0;
			};
		})(), _el$33);
		insert(_el$8, (() => {
			var _c$2 = memo(() => {
				return !!(props.settings.imageCloseDx !== 0 || props.settings.imageCloseDy !== 0);
			});
			return () => {
				return _c$2() ? (() => {
					var _el$53 = _tmpl$6$3();
					addEvent(_el$53, "click", props.onResetImageClose, true);
					return _el$53;
				})() : void 0;
			};
		})(), _el$34);
		insert(_el$37, (() => {
			var _c$3 = memo(() => {
				return !!props.showTree;
			});
			return () => {
				return _c$3() ? (() => {
					var _el$54 = _tmpl$7$2();
					addEvent(_el$54, "click", props.onToggleTree, true);
					effect(() => `rounded-[10px] border px-2 py-2 text-[12.5px] ${props.treeOpen ? "border-transparent bg-[#2f7fd8] text-white" : "border-white/10 bg-[#182b42] text-[#eef4fb]"}`, (_v$, _$p) => {
						className(_el$54, _v$, _$p);
					});
					return _el$54;
				})() : void 0;
			};
		})(), _el$38);
		insert(_el$37, (() => {
			var _c$4 = memo(() => {
				return !!props.showContext;
			});
			return () => {
				return _c$4() ? (() => {
					var _el$55 = _tmpl$8$2();
					addEvent(_el$55, "click", props.onToggleContext, true);
					effect(() => `rounded-[10px] border px-2 py-2 text-[12.5px] ${props.contextOpen ? "border-transparent bg-[#2f7fd8] text-white" : "border-white/10 bg-[#182b42] text-[#eef4fb]"}`, (_v$, _$p) => {
						className(_el$55, _v$, _$p);
					});
					return _el$55;
				})() : void 0;
			};
		})(), _el$39);
		addEvent(_el$39, "click", props.onCloseDialog, true);
		addEvent(_el$40, "click", props.onRefitDialog, true);
		insert(_el$35, (() => {
			var _c$5 = memo(() => {
				return !!(props.showImage && props.hasImage);
			});
			return () => {
				return _c$5() ? (() => {
					var _el$56 = _tmpl$3$3();
					addEvent(_el$56, "click", props.onToggleImage, true);
					insert(_el$56, () => {
						return props.imageOpen ? "收起图片抽屉" : "打开图片抽屉";
					});
					effect(() => `mt-1.5 w-full rounded-[10px] border px-2 py-2 text-[12.5px] ${props.imageOpen ? "border-transparent bg-[#2f7fd8] text-white" : "border-white/10 bg-[#182b42] text-[#eef4fb]"}`, (_v$, _$p) => {
						className(_el$56, _v$, _$p);
					});
					return _el$56;
				})() : void 0;
			};
		})(), _el$41);
		addEvent(_el$41, "click", props.onUnlockTouch, true);
		addEvent(_el$42, "click", props.onToggleLayout, true);
		insert(_el$42, () => {
			return props.mobile ? "切换桌面布局（1024 宽）" : "切换移动布局（设备宽度）";
		});
		insert(_el$45, (() => {
			var _c$6 = memo(() => {
				return !!session()?.supported;
			});
			return () => {
				return _c$6() ? (() => {
					var _el$57 = _tmpl$9$2();
					effect(() => `h-2 w-2 shrink-0 rounded-full ${session()?.hasSession ? "bg-[#4cd18a] shadow-[0_0_8px_rgba(76,209,138,.65)]" : "bg-[#ffb74d]"}`, (_v$, _$p) => {
						className(_el$57, _v$, _$p);
					});
					return _el$57;
				})() : _tmpl$10$2();
			};
		})(), _el$46);
		insert(_el$46, createComponent(Show, {
			get when() {
				return session()?.supported;
			},
			fallback: "GM_cookie 不可用（不影响阅读）",
			get children() {
				return [
					"会话 cookie ",
					memo(() => {
						return session()?.count;
					}),
					" 个",
					memo(() => {
						return session()?.hasSession ? " · 已登录" : " · 未检测到会话名";
					})
				];
			}
		}));
		insert(_el$47, () => {
			return props.mobile ? "当前：移动布局" : "当前：桌面布局";
		}, _el$48);
		effect(() => {
			return {
				e: `${props.vv.left}px`,
				t: `${props.vv.top}px`,
				a: `${props.vv.width}px`,
				o: `${props.vv.height}px`,
				i: `${left()}px`,
				n: `${top()}px`,
				s: `${width()}px`,
				h: `${maxHeight()}px`,
				r: props.settings.speed,
				d: `flex-1 rounded-lg px-2 py-1.5 text-xs ${props.settings.mode === "scroll" ? "bg-[#2f7fd8] text-white" : "text-slate-400"}`,
				l: `flex-1 rounded-lg px-2 py-1.5 text-xs ${props.settings.mode === "drag" ? "bg-[#2f7fd8] text-white" : "text-slate-400"}`,
				u: !props.hasDialog,
				c: !props.hasDialog,
				w: heldRead()
			};
		}, ({ e, t, a, o, i, n, s, h, r, d, l, u, c, w }, _p$) => {
			e !== _p$?.e && setStyleProperty(_el$3, "left", e);
			t !== _p$?.t && setStyleProperty(_el$3, "top", t);
			a !== _p$?.a && setStyleProperty(_el$3, "width", a);
			o !== _p$?.o && setStyleProperty(_el$3, "height", o);
			i !== _p$?.i && setStyleProperty(_el$4, "left", i);
			n !== _p$?.n && setStyleProperty(_el$4, "top", n);
			s !== _p$?.s && setStyleProperty(_el$4, "width", s);
			h !== _p$?.h && setStyleProperty(_el$4, "max-height", h);
			(r !== _p$?.r || !w) && (_el$16.value = r ?? "");
			className(_el$20, d, _p$?.d);
			className(_el$21, l, _p$?.l);
			u !== _p$?.u && setAttribute(_el$39, "disabled", u);
			c !== _p$?.c && setAttribute(_el$40, "disabled", c);
		});
		return _el$3;
	}
	delegateEvents(["click", "input"]);
	var _tmpl$$10 = template(`<button type=button class="anx-close-fab pointer-events-auto fixed z-[7] flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full text-white shadow-[0_6px_18px_rgba(229,57,53,.45)]"aria-label=关闭当前弹窗 style="background:linear-gradient(180deg, #ff6b6b, #e53935)"><span class="text-[22px] leading-[17px]">×</span><span class="text-[8.5px] leading-[10px] opacity-95">关弹窗`);
	function CloseFab(props) {
		const left = () => props.vv.left + props.vv.width - 54;
		const top = () => props.vv.top + 62;
		var _el$ = _tmpl$$10();
		addEvent(_el$, "click", props.onClose, true);
		effect(() => {
			return {
				e: `${left()}px`,
				t: `${top()}px`
			};
		}, ({ e, t }, _p$) => {
			e !== _p$?.e && setStyleProperty(_el$, "left", e);
			t !== _p$?.t && setStyleProperty(_el$, "top", t);
		});
		return _el$;
	}
	delegateEvents(["click"]);
	var _tmpl$$9 = template(`<div role=button aria-label=关闭抽屉>`);
	var _tmpl$2$4 = template(`<button type=button aria-label=关闭抽屉>×`);
	function drawerWidth(kind, viewportWidth) {
		return kind === "tree" ? Math.min(viewportWidth * .86, 340) : Math.min(viewportWidth * .9, 380);
	}
	function DrawerClose(props) {
		const width = () => drawerWidth(props.kind, props.vv.width);
		const gutterLeft = () => props.vv.left + width();
		const gutterWidth = () => Math.max(0, props.vv.width - width());
		const buttonLeft = () => gutterLeft() + (gutterWidth() - 32) / 2;
		const top = () => props.vv.top + 58;
		const interactive = () => props.siteOverlay ? "pointer-events-none" : "pointer-events-auto";
		return [(() => {
			var _el$ = _tmpl$$9();
			addEvent(_el$, "click", props.onClose, true);
			effect(() => {
				return {
					e: `anx-drawer-backdrop fixed z-[1] bg-black/25 touch-none ${interactive()}`,
					t: `${gutterLeft()}px`,
					a: `${props.vv.top}px`,
					o: `${gutterWidth()}px`,
					i: `${props.vv.height}px`
				};
			}, ({ e, t, a, o, i }, _p$) => {
				className(_el$, e, _p$?.e);
				t !== _p$?.t && setStyleProperty(_el$, "left", t);
				a !== _p$?.a && setStyleProperty(_el$, "top", a);
				o !== _p$?.o && setStyleProperty(_el$, "width", o);
				i !== _p$?.i && setStyleProperty(_el$, "height", i);
			});
			return _el$;
		})(), (() => {
			var _el$2 = _tmpl$2$4();
			addEvent(_el$2, "click", props.onClose, true);
			effect(() => {
				return {
					e: `anx-drawer-close fixed z-[8] h-[32px] w-[32px] rounded-[10px] border border-white/15 bg-[#0d1827]/95 text-[20px] leading-none text-white shadow-[0_4px_14px_rgba(0,0,0,.4)] ${interactive()}`,
					t: `${buttonLeft()}px`,
					a: `${top()}px`
				};
			}, ({ e, t, a }, _p$) => {
				className(_el$2, e, _p$?.e);
				t !== _p$?.t && setStyleProperty(_el$2, "left", t);
				a !== _p$?.a && setStyleProperty(_el$2, "top", a);
			});
			return _el$2;
		})()];
	}
	delegateEvents(["click"]);
	var _tmpl$$8 = template(`<button type=button class="anx-image-quick pointer-events-auto absolute -top-[7px] -right-[7px] flex h-[30px] w-[30px] items-center justify-center rounded-full border border-[#ffab40]/70 bg-[#101c2d]/95 text-[#ffab40] shadow-[0_4px_14px_rgba(0,0,0,.5),0_0_0_3px_rgba(255,171,64,.12)] backdrop-blur transition-transform active:scale-95"aria-label=打开图片抽屉><svg viewBox="0 0 24 24"class="h-[17px] w-[17px]"fill=none stroke=currentColor stroke-width=1.9 stroke-linecap=round stroke-linejoin=round aria-hidden=true><rect x=3 y=5 width=18 height=14 rx=2></rect><circle cx=8.5 cy=10 r=1.5></circle><path d="m3 17 5-5 4 4 2-2 7 6">`);
	function ImageToggle(props) {
		var _el$ = _tmpl$$8();
		_el$._$$click = (event) => {
			event.preventDefault();
			event.stopPropagation();
			props.onOpen();
		};
		return _el$;
	}
	delegateEvents(["click"]);
	var _tmpl$$7 = template(`<svg viewBox="0 0 24 24"class="h-[18px] w-[18px]"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><!><!><!><!><!><!><!><!>`);
	var _tmpl$2$3 = template(`<svg><path d="M4 7h16M4 12h16M4 17h16"></svg>`, 2);
	var _tmpl$3$2 = template(`<svg><path d="M6 6l12 12M18 6L6 18"></svg>`, 2);
	var _tmpl$4$2 = template(`<svg><path d="M5 6h6M5 12h10M5 18h7"></svg>`, 2);
	var _tmpl$5$2 = template(`<svg><path d="M17 6v.01M19 12v.01M16 18v.01"></svg>`, 2);
	var _tmpl$6$2 = template(`<svg><path d="M4 5h16l-6 7v5l-4 2v-7L4 5Z"></svg>`, 2);
	var _tmpl$7$1 = template(`<svg><rect x=3 y=5 width=18 height=14 rx=2></svg>`, 2);
	var _tmpl$8$1 = template(`<svg><circle cx=8.5 cy=10 r=1.5></svg>`, 2);
	var _tmpl$9$1 = template(`<svg><path d="m3 17 5-5 4 4 2-2 7 6"></svg>`, 2);
	var _tmpl$10$1 = template(`<svg><path d="m12 3 2.7 5.4 6 .9-4.35 4.24 1.03 5.98L12 16.7l-5.38 2.82 1.03-5.98L3.3 9.3l6-.9L12 3Z"></svg>`, 2);
	var _tmpl$11$1 = template(`<svg><circle cx=12 cy=12 r=3></svg>`, 2);
	var _tmpl$12$1 = template(`<svg><path d="M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.4-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.2-.8.2-1.2Z"></svg>`, 2);
	var _tmpl$13$1 = template(`<svg><rect x=5 y=11 width=14 height=9 rx=2></svg>`, 2);
	var _tmpl$14$1 = template(`<svg><path d="M8 11V8a4 4 0 0 1 7.5-2"></svg>`, 2);
	var _tmpl$15$1 = template(`<div><button type=button data-anx-tap=none></button><!>`);
	var _tmpl$16 = template(`<div class="anx-dock-popover pointer-events-auto absolute bottom-[60px] left-0 w-48 rounded-2xl border border-white/15 bg-[#0d1827]/95 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,.55)] backdrop-blur-xl"><div class="px-3 pt-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase"></div><button type=button class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors text-[#ffd699] active:bg-white/10">收藏夹</button><button type=button class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors text-slate-200 active:bg-white/10">完整设置</button><button type=button class="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors text-[#ffd699] active:bg-white/10">解锁触摸</button><div class="px-3 pt-1.5 pb-0.5 text-[10.5px] leading-snug text-slate-500">长按菜单按钮可上下移动`);
	var _tmpl$17 = template(`<div class="my-1 h-px bg-white/10">`);
	var _tmpl$18 = template(`<button type=button>目录`);
	var _tmpl$19 = template(`<button type=button>筛选 / 飞机号`);
	var _tmpl$20 = template(`<button type=button>图片`);
	var LONG_PRESS_MS$1 = 380;
	var MOVE_SLOP$1 = 8;
	function Icon$1(props) {
		var _el$ = _tmpl$$7();
		var _el$2 = _el$.firstChild;
		var _el$3 = _el$2.nextSibling;
		var _el$4 = _el$3.nextSibling;
		var _el$5 = _el$4.nextSibling;
		var _el$6 = _el$5.nextSibling;
		var _el$7 = _el$6.nextSibling;
		var _el$8 = _el$7.nextSibling;
		var _el$9 = _el$8.nextSibling;
		insert(_el$, (() => {
			var _c$ = memo(() => {
				return props.name === "menu";
			});
			return () => {
				return _c$() && _tmpl$2$3();
			};
		})(), _el$2);
		insert(_el$, (() => {
			var _c$2 = memo(() => {
				return props.name === "close";
			});
			return () => {
				return _c$2() && _tmpl$3$2();
			};
		})(), _el$3);
		insert(_el$, (() => {
			var _c$3 = memo(() => {
				return props.name === "tree";
			});
			return () => {
				return _c$3() && [_tmpl$4$2(), _tmpl$5$2()];
			};
		})(), _el$4);
		insert(_el$, (() => {
			var _c$4 = memo(() => {
				return props.name === "filter";
			});
			return () => {
				return _c$4() && _tmpl$6$2();
			};
		})(), _el$5);
		insert(_el$, (() => {
			var _c$5 = memo(() => {
				return props.name === "image";
			});
			return () => {
				return _c$5() && [
					_tmpl$7$1(),
					_tmpl$8$1(),
					_tmpl$9$1()
				];
			};
		})(), _el$6);
		insert(_el$, (() => {
			var _c$6 = memo(() => {
				return props.name === "star";
			});
			return () => {
				return _c$6() && _tmpl$10$1();
			};
		})(), _el$7);
		insert(_el$, (() => {
			var _c$7 = memo(() => {
				return props.name === "gear";
			});
			return () => {
				return _c$7() && [_tmpl$11$1(), _tmpl$12$1()];
			};
		})(), _el$8);
		insert(_el$, (() => {
			var _c$8 = memo(() => {
				return props.name === "unlock";
			});
			return () => {
				return _c$8() && [_tmpl$13$1(), _tmpl$14$1()];
			};
		})(), _el$9);
		return _el$;
	}
	var itemBase = "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-[13px] transition-colors";
	function SideDock(props) {
		const left = () => props.vv.left + 14;
		const top = () => props.vv.top + props.vv.height - 76 - props.lift;
		const [dragging, setDragging] = createSignal(false);
		let press = null;
		let windowListening = false;
		onCleanup(() => {
			if (press) window.clearTimeout(press.timer);
			removeWindowListeners();
		});
		const onWindowMove = (event) => {
			const current = press;
			if (!current || event.pointerId !== current.id) return;
			const dy = current.y - event.clientY;
			if (!current.dragging) {
				if (Math.abs(dy) > MOVE_SLOP$1) {
					window.clearTimeout(current.timer);
					press = null;
					removeWindowListeners();
				}
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			props.onDragMove(current.lift + dy);
		};
		const onWindowUp = (event) => {
			if (!press || event.pointerId !== press.id) return;
			endPress(event, false);
		};
		const onWindowCancel = (event) => {
			if (!press || event.pointerId !== press.id) return;
			endPress(event, true);
		};
		const removeWindowListeners = () => {
			if (!windowListening) return;
			windowListening = false;
			window.removeEventListener("pointermove", onWindowMove, true);
			window.removeEventListener("pointerup", onWindowUp, true);
			window.removeEventListener("pointercancel", onWindowCancel, true);
		};
		const addWindowListeners = () => {
			if (windowListening) return;
			windowListening = true;
			window.addEventListener("pointermove", onWindowMove, {
				capture: true,
				passive: false
			});
			window.addEventListener("pointerup", onWindowUp, true);
			window.addEventListener("pointercancel", onWindowCancel, true);
		};
		const onPointerDown = (event) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			if (press) window.clearTimeout(press.timer);
			removeWindowListeners();
			press = {
				id: event.pointerId,
				y: event.clientY,
				lift: props.lift,
				dragging: false,
				timer: window.setTimeout(() => {
					if (!press) return;
					press.dragging = true;
					setDragging(true);
					props.onDragStart();
				}, LONG_PRESS_MS$1)
			};
			addWindowListeners();
		};
		const endPress = (event, cancelled) => {
			const current = press;
			press = null;
			removeWindowListeners();
			if (!current || event.pointerId !== current.id) return;
			window.clearTimeout(current.timer);
			setDragging(false);
			if (current.dragging) {
				props.onDragEnd();
				return;
			}
			if (!cancelled) props.onToggle();
		};
		var _el$23 = _tmpl$15$1();
		var _el$24 = _el$23.firstChild;
		var _el$25 = _el$24.nextSibling;
		insert(_el$23, (() => {
			var _c$9 = memo(() => {
				return !!(props.open && !dragging());
			});
			return () => {
				return _c$9() ? (() => {
					var _el$26 = _tmpl$16();
					var _el$27 = _el$26.firstChild;
					var _el$28 = _el$27.nextSibling;
					var _el$29 = _el$28.firstChild;
					var _el$30 = _el$28.nextSibling;
					var _el$31 = _el$30.firstChild;
					var _el$32 = _el$30.nextSibling;
					var _el$33 = _el$32.firstChild;
					insert(_el$27, () => {
						return props.showTree || props.showContext ? "左侧面板" : "快捷操作";
					});
					insert(_el$26, (() => {
						var _c$11 = memo(() => {
							return !!(props.showTree || props.showContext || props.showImage);
						});
						return () => {
							return _c$11() ? [
								memo(() => {
									return memo(() => {
										return !!props.showTree;
									})() ? (() => {
										var _el$35 = _tmpl$18();
										var _el$36 = _el$35.firstChild;
										addEvent(_el$35, "click", props.onTree, true);
										insert(_el$35, createComponent(Icon$1, { name: "tree" }), _el$36);
										effect(() => `${itemBase} ${props.treeOpen ? "bg-[#2f7fd8]/25 text-white" : "text-slate-200 active:bg-white/10"}`, (_v$, _$p) => {
											className(_el$35, _v$, _$p);
										});
										return _el$35;
									})() : props.showTree;
								}),
								memo(() => {
									return memo(() => {
										return !!props.showContext;
									})() ? (() => {
										var _el$37 = _tmpl$19();
										var _el$38 = _el$37.firstChild;
										addEvent(_el$37, "click", props.onContext, true);
										insert(_el$37, createComponent(Icon$1, { name: "filter" }), _el$38);
										effect(() => `${itemBase} ${props.contextOpen ? "bg-[#2f7fd8]/25 text-white" : "text-slate-200 active:bg-white/10"}`, (_v$, _$p) => {
											className(_el$37, _v$, _$p);
										});
										return _el$37;
									})() : props.showContext;
								}),
								memo(() => {
									return memo(() => {
										return !!(props.showImage && props.hasImage);
									})() ? (() => {
										var _el$39 = _tmpl$20();
										var _el$40 = _el$39.firstChild;
										addEvent(_el$39, "click", props.onImage, true);
										insert(_el$39, createComponent(Icon$1, { name: "image" }), _el$40);
										effect(() => `${itemBase} ${props.imageOpen ? "bg-[#2f7fd8]/25 text-white" : "text-slate-200 active:bg-white/10"}`, (_v$, _$p) => {
											className(_el$39, _v$, _$p);
										});
										return _el$39;
									})() : props.showImage && props.hasImage;
								}),
								_tmpl$17()
							] : props.showTree || props.showContext || props.showImage;
						};
					})(), _el$28);
					addEvent(_el$28, "click", props.onFavorites, true);
					insert(_el$28, createComponent(Icon$1, { name: "star" }), _el$29);
					addEvent(_el$30, "click", props.onSettings, true);
					insert(_el$30, createComponent(Icon$1, { name: "gear" }), _el$31);
					addEvent(_el$32, "click", props.onUnlock, true);
					insert(_el$32, createComponent(Icon$1, { name: "unlock" }), _el$33);
					return _el$26;
				})() : props.open && !dragging();
			};
		})(), _el$24);
		_el$24._$$click = (event) => {
			if (event.detail === 0) props.onToggle();
		};
		_el$24._$$contextmenu = (event) => event.preventDefault();
		_el$24._$$pointerdown = onPointerDown;
		insert(_el$24, createComponent(Icon$1, { get name() {
			return props.open ? "close" : "menu";
		} }));
		insert(_el$23, (() => {
			var _c$10 = memo(() => {
				return !!(props.showImage && props.hasImage && !props.imageOpen);
			});
			return () => {
				return _c$10() ? createComponent(ImageToggle, { get onOpen() {
					return props.onImage;
				} }) : props.showImage && props.hasImage && !props.imageOpen;
			};
		})(), _el$25);
		effect(() => {
			return {
				e: `anx-dock pointer-events-none fixed z-[7] ${dragging() ? "anx-dock-dragging" : ""}`,
				t: `${left()}px`,
				a: `${top()}px`,
				o: `anx-dock-btn pointer-events-auto flex h-[52px] w-[52px] touch-none select-none items-center justify-center rounded-2xl border border-white/20 shadow-[0_8px_24px_rgba(0,0,0,.45)] backdrop-blur transition-transform ${dragging() ? "scale-110 border-white/50 bg-[#2f7fd8] text-white" : ""} ${props.open ? "bg-[#2f7fd8] text-white" : "bg-[#101c2d]/95 text-[#eef4fb]"}`,
				i: props.open ? "收起侧栏菜单" : "打开目录/筛选菜单；长按可上下移动",
				n: props.open ? "true" : "false"
			};
		}, ({ e, t, a, o, i, n }, _p$) => {
			className(_el$23, e, _p$?.e);
			t !== _p$?.t && setStyleProperty(_el$23, "left", t);
			a !== _p$?.a && setStyleProperty(_el$23, "top", a);
			className(_el$24, o, _p$?.o);
			i !== _p$?.i && setAttribute(_el$24, "aria-label", i);
			n !== _p$?.n && setAttribute(_el$24, "aria-expanded", n);
		});
		return _el$23;
	}
	delegateEvents([
		"pointerdown",
		"contextmenu",
		"click"
	]);
	var _tmpl$$6 = template(`<button type=button data-anx-tap=none aria-label=收起图片抽屉；长按可拖动><span class="text-[20px] leading-none">×</span><span>收起图片`);
	var LONG_PRESS_MS = 380;
	var MOVE_SLOP = 8;
	var EDGE = 4;
	var NAVBAR = 56;
	function ImageDrawerClose(props) {
		const [dx, setDx] = createSignal(props.dx);
		const [dy, setDy] = createSignal(props.dy);
		const [dragging, setDragging] = createSignal(false);
		let buttonEl;
		let press = null;
		onCleanup(() => {
			if (press) window.clearTimeout(press.timer);
		});
		onSettled(() => {
			const next = clampPosition(baseLeft() + dx(), baseTop() + dy());
			const nx = next.left - baseLeft();
			const ny = next.top - baseTop();
			if (nx !== dx() || ny !== dy()) {
				setDx(nx);
				setDy(ny);
				props.onMoveEnd(nx, ny);
			}
		});
		const baseLeft = () => props.vv.left + props.vv.width - 126;
		const baseTop = () => props.vv.top + props.vv.height - 64;
		const clampPosition = (left, top) => {
			const width = buttonEl?.offsetWidth ?? 96;
			const height = buttonEl?.offsetHeight ?? 44;
			return {
				left: Math.min(props.vv.left + props.vv.width - width - EDGE, Math.max(props.vv.left + EDGE, left)),
				top: Math.min(props.vv.top + props.vv.height - height - EDGE, Math.max(props.vv.top + NAVBAR, top))
			};
		};
		const onPointerDown = (event) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			event.currentTarget.setPointerCapture(event.pointerId);
			press = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				dx: dx(),
				dy: dy(),
				dragging: false,
				timer: window.setTimeout(() => {
					if (!press) return;
					press.dragging = true;
					setDragging(true);
				}, LONG_PRESS_MS)
			};
		};
		const onPointerMove = (event) => {
			const current = press;
			if (!current || event.pointerId !== current.id) return;
			const moveX = event.clientX - current.x;
			const moveY = event.clientY - current.y;
			if (!current.dragging) {
				if (Math.hypot(moveX, moveY) > MOVE_SLOP) {
					window.clearTimeout(current.timer);
					press = null;
				}
				return;
			}
			event.preventDefault();
			const next = clampPosition(baseLeft() + current.dx + moveX, baseTop() + current.dy + moveY);
			setDx(next.left - baseLeft());
			setDy(next.top - baseTop());
		};
		const endPress = (event, cancelled) => {
			const current = press;
			press = null;
			if (!current || event.pointerId !== current.id) return;
			window.clearTimeout(current.timer);
			setDragging(false);
			if (current.dragging) {
				props.onMoveEnd(dx(), dy());
				return;
			}
			if (!cancelled) props.onClose();
		};
		const onLostCapture = () => {
			if (!press) return;
			const wasDragging = press.dragging;
			window.clearTimeout(press.timer);
			press = null;
			setDragging(false);
			if (wasDragging) props.onMoveEnd(dx(), dy());
		};
		var _el$ = _tmpl$$6();
		_el$._$$click = (event) => {
			if (event.detail === 0) props.onClose();
		};
		_el$._$$contextmenu = (event) => event.preventDefault();
		_el$.addEventListener("lostpointercapture", onLostCapture);
		_el$.addEventListener("pointercancel", (event) => endPress(event, true));
		_el$._$$pointerup = (event) => endPress(event, false);
		_el$._$$pointermove = onPointerMove;
		_el$._$$pointerdown = onPointerDown;
		ref(() => {
			return (el) => buttonEl = el;
		}, _el$);
		effect(() => {
			return {
				e: `anx-image-close pointer-events-auto fixed z-[8] flex h-[44px] touch-none select-none items-center gap-1.5 rounded-full border px-4 text-[12.5px] shadow-[0_6px_20px_rgba(0,0,0,.45)] backdrop-blur ${dragging() ? "border-white/50 bg-[#2f7fd8] text-white" : "border-white/25 bg-[#0d1827]/95 text-[#eef4fb]"}`,
				t: `${baseLeft() + dx()}px`,
				a: `${baseTop() + dy()}px`
			};
		}, ({ e, t, a }, _p$) => {
			className(_el$, e, _p$?.e);
			t !== _p$?.t && setStyleProperty(_el$, "left", t);
			a !== _p$?.a && setStyleProperty(_el$, "top", a);
		});
		return _el$;
	}
	delegateEvents([
		"pointerdown",
		"pointermove",
		"pointerup",
		"contextmenu",
		"click"
	]);
	var _tmpl$$5 = template(`<button type=button><svg viewBox="0 0 24 24"class="h-[18px] w-[18px]"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="M8 6h12M8 12h12M8 18h12"></path><path d="M4 6v.01M4 12v.01M4 18v.01"></path></svg><span>`);
	function SearchResultsToggle(props) {
		const left = () => props.vv.left + props.vv.width / 2;
		const top = () => props.vv.top + 4;
		var _el$ = _tmpl$$5();
		var _el$3 = _el$.firstChild.nextSibling;
		addEvent(_el$, "click", props.onToggle, true);
		insert(_el$3, () => {
			return props.open ? "收起结果" : "结果";
		});
		effect(() => {
			return {
				e: `anx-results-toggle pointer-events-auto fixed z-[8] flex h-[42px] -translate-x-1/2 items-center gap-1.5 rounded-full border px-3.5 text-[12px] shadow-[0_6px_20px_rgba(0,0,0,.45)] backdrop-blur ${props.open ? "border-transparent bg-[#2f7fd8] text-white" : "border-white/25 bg-[#101c2d]/95 text-[#eef4fb]"}`,
				t: props.open ? "收起结果列表" : "打开结果列表",
				a: props.open ? "true" : "false",
				o: `${left()}px`,
				i: `${top()}px`
			};
		}, ({ e, t, a, o, i }, _p$) => {
			className(_el$, e, _p$?.e);
			t !== _p$?.t && setAttribute(_el$, "aria-label", t);
			a !== _p$?.a && setAttribute(_el$, "aria-expanded", a);
			o !== _p$?.o && setStyleProperty(_el$, "left", o);
			i !== _p$?.i && setStyleProperty(_el$, "top", i);
		});
		return _el$;
	}
	delegateEvents(["click"]);
	var _tmpl$$4 = template(`<svg viewBox="0 0 24 24"class="h-[18px] w-[18px]"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><!><!><!><!><!><!><!>`);
	var _tmpl$2$2 = template(`<svg><path d="M4 7h16M4 12h16M4 17h16"></svg>`, 2);
	var _tmpl$3$1 = template(`<svg><path d="M6 6l12 12M18 6L6 18"></svg>`, 2);
	var _tmpl$4$1 = template(`<svg><circle cx=11 cy=11 r=6></svg>`, 2);
	var _tmpl$5$1 = template(`<svg><path d="m16 16 4 4"></svg>`, 2);
	var _tmpl$6$1 = template(`<svg><path d="M4 5h7v15H4zM13 5h7v15h-7z"></svg>`, 2);
	var _tmpl$7 = template(`<svg><path d="M7 9h1M16 9h1"></svg>`, 2);
	var _tmpl$8 = template(`<svg><path d="M14 6a4 4 0 0 0-5 5L4 16l4 4 5-5a4 4 0 0 0 5-5l-3 3-3-3 3-3Z"></svg>`, 2);
	var _tmpl$9 = template(`<svg><circle cx=12 cy=12 r=9></svg>`, 2);
	var _tmpl$10 = template(`<svg><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-.9.6-1.5 1.1-1.5 2.2M12 17v.01"></svg>`, 2);
	var _tmpl$11 = template(`<svg><path d="M12 3v8"></svg>`, 2);
	var _tmpl$12 = template(`<svg><path d="M6.5 6.5a8 8 0 1 0 11 0"></svg>`, 2);
	var _tmpl$13 = template(`<button type=button>`);
	var _tmpl$14 = template(`<div class="anx-nav-backdrop pointer-events-auto fixed z-[8] bg-black/40"role=button aria-label=关闭导航菜单>`);
	var _tmpl$15 = template(`<div class="anx-nav-panel pointer-events-auto fixed z-[9] overflow-auto rounded-2xl border border-white/15 bg-[#0d1827]/97 p-2 shadow-[0_20px_56px_rgba(0,0,0,.6)] backdrop-blur-xl"><div class="flex items-center justify-between px-2 pt-1 pb-2"><div class="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">导航</div><button type=button class="h-7 w-7 rounded-lg bg-white/5 text-lg leading-none text-slate-400"aria-label=关闭导航菜单>×</button></div><button type=button class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13.5px] text-[#eef4fb] active:bg-white/10">Data Search</button><button type=button class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13.5px] text-[#eef4fb] active:bg-white/10">My Library</button><button type=button class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13.5px] text-[#eef4fb] active:bg-white/10">Troubleshooting</button><div class="my-1 h-px bg-white/10"></div><button type=button class="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13.5px] text-[#eef4fb] active:bg-white/10">Help Centre</button><button type=button><!><!>`);
	function Icon(props) {
		var _el$ = _tmpl$$4();
		var _el$2 = _el$.firstChild;
		var _el$3 = _el$2.nextSibling;
		var _el$4 = _el$3.nextSibling;
		var _el$5 = _el$4.nextSibling;
		var _el$6 = _el$5.nextSibling;
		var _el$7 = _el$6.nextSibling;
		var _el$8 = _el$7.nextSibling;
		insert(_el$, (() => {
			var _c$ = memo(() => {
				return props.name === "menu";
			});
			return () => {
				return _c$() && _tmpl$2$2();
			};
		})(), _el$2);
		insert(_el$, (() => {
			var _c$2 = memo(() => {
				return props.name === "close";
			});
			return () => {
				return _c$2() && _tmpl$3$1();
			};
		})(), _el$3);
		insert(_el$, (() => {
			var _c$3 = memo(() => {
				return props.name === "search";
			});
			return () => {
				return _c$3() && [_tmpl$4$1(), _tmpl$5$1()];
			};
		})(), _el$4);
		insert(_el$, (() => {
			var _c$4 = memo(() => {
				return props.name === "library";
			});
			return () => {
				return _c$4() && [_tmpl$6$1(), _tmpl$7()];
			};
		})(), _el$5);
		insert(_el$, (() => {
			var _c$5 = memo(() => {
				return props.name === "build";
			});
			return () => {
				return _c$5() && _tmpl$8();
			};
		})(), _el$6);
		insert(_el$, (() => {
			var _c$6 = memo(() => {
				return props.name === "help";
			});
			return () => {
				return _c$6() && [_tmpl$9(), _tmpl$10()];
			};
		})(), _el$7);
		insert(_el$, (() => {
			var _c$7 = memo(() => {
				return props.name === "power";
			});
			return () => {
				return _c$7() && [_tmpl$11(), _tmpl$12()];
			};
		})(), _el$8);
		return _el$;
	}
	var row = "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[13.5px] text-[#eef4fb] active:bg-white/10";
	function NavMenu(props) {
		const buttonLeft = () => props.vv.left + props.vv.width - 50;
		const buttonTop = () => props.vv.top + 5;
		const panelLeft = () => props.vv.left + 8;
		const panelTop = () => props.vv.top + 59;
		const panelWidth = () => props.vv.width - 16;
		const panelMaxHeight = () => Math.max(240, props.vv.height - 78);
		const [confirmLogout, setConfirmLogout] = createSignal(false);
		let logoutTimer = 0;
		onCleanup(() => window.clearTimeout(logoutTimer));
		createEffect(() => props.open, (open) => {
			if (!open) setConfirmLogout(false);
		});
		const handleLogout = () => {
			if (confirmLogout()) {
				props.onLogout();
				return;
			}
			setConfirmLogout(true);
			window.clearTimeout(logoutTimer);
			logoutTimer = window.setTimeout(() => setConfirmLogout(false), 2600);
		};
		return [(() => {
			var _el$20 = _tmpl$13();
			addEvent(_el$20, "click", props.onToggle, true);
			insert(_el$20, createComponent(Icon, { get name() {
				return props.open ? "close" : "menu";
			} }));
			effect(() => {
				return {
					e: `anx-nav-btn pointer-events-auto fixed z-[9] flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-white/20 shadow-[0_6px_18px_rgba(0,0,0,.4)] backdrop-blur ${props.open ? "bg-[#2f7fd8] text-white" : "bg-[#101c2d]/95 text-[#eef4fb]"}`,
					t: props.open ? "关闭导航菜单" : "打开导航菜单",
					a: props.open ? "true" : "false",
					o: `${buttonLeft()}px`,
					i: `${buttonTop()}px`
				};
			}, ({ e, t, a, o, i }, _p$) => {
				className(_el$20, e, _p$?.e);
				t !== _p$?.t && setAttribute(_el$20, "aria-label", t);
				a !== _p$?.a && setAttribute(_el$20, "aria-expanded", a);
				o !== _p$?.o && setStyleProperty(_el$20, "left", o);
				i !== _p$?.i && setStyleProperty(_el$20, "top", i);
			});
			return _el$20;
		})(), memo(() => {
			return memo(() => {
				return !!props.open;
			})() ? [(() => {
				var _el$21 = _tmpl$14();
				addEvent(_el$21, "click", props.onToggle, true);
				effect(() => {
					return {
						e: `${props.vv.left}px`,
						t: `${props.vv.top}px`,
						a: `${props.vv.width}px`,
						o: `${props.vv.height}px`
					};
				}, ({ e, t, a, o }, _p$) => {
					e !== _p$?.e && setStyleProperty(_el$21, "left", e);
					t !== _p$?.t && setStyleProperty(_el$21, "top", t);
					a !== _p$?.a && setStyleProperty(_el$21, "width", a);
					o !== _p$?.o && setStyleProperty(_el$21, "height", o);
				});
				return _el$21;
			})(), (() => {
				var _el$22 = _tmpl$15();
				var _el$23 = _el$22.firstChild;
				var _el$25 = _el$23.firstChild.nextSibling;
				var _el$26 = _el$23.nextSibling;
				var _el$27 = _el$26.firstChild;
				var _el$28 = _el$26.nextSibling;
				var _el$29 = _el$28.firstChild;
				var _el$30 = _el$28.nextSibling;
				var _el$31 = _el$30.firstChild;
				var _el$33 = _el$30.nextSibling.nextSibling;
				var _el$34 = _el$33.firstChild;
				var _el$35 = _el$33.nextSibling;
				var _el$36 = _el$35.firstChild;
				var _el$37 = _el$36.nextSibling;
				addEvent(_el$25, "click", props.onToggle, true);
				addEvent(_el$26, "click", props.onDataSearch, true);
				insert(_el$26, createComponent(Icon, { name: "search" }), _el$27);
				addEvent(_el$28, "click", props.onLibrary, true);
				insert(_el$28, createComponent(Icon, { name: "library" }), _el$29);
				addEvent(_el$30, "click", props.onTroubleshooting, true);
				insert(_el$30, createComponent(Icon, { name: "build" }), _el$31);
				addEvent(_el$33, "click", props.onHelp, true);
				insert(_el$33, createComponent(Icon, { name: "help" }), _el$34);
				_el$35._$$click = handleLogout;
				insert(_el$35, createComponent(Icon, { name: "power" }), _el$36);
				insert(_el$35, () => {
					return confirmLogout() ? "再点一次确认退出" : "Logout";
				}, _el$37);
				effect(() => {
					return {
						e: `${panelLeft()}px`,
						t: `${panelTop()}px`,
						a: `${panelWidth()}px`,
						o: `${panelMaxHeight()}px`,
						i: `${row} ${confirmLogout() ? "bg-[#b3261e]/35 text-[#ffd9dc]" : "text-[#ffc9cf]"}`
					};
				}, ({ e, t, a, o, i }, _p$) => {
					e !== _p$?.e && setStyleProperty(_el$22, "left", e);
					t !== _p$?.t && setStyleProperty(_el$22, "top", t);
					a !== _p$?.a && setStyleProperty(_el$22, "width", a);
					o !== _p$?.o && setStyleProperty(_el$22, "max-height", o);
					className(_el$35, i, _p$?.i);
				});
				return _el$22;
			})()] : void 0;
		})];
	}
	delegateEvents(["click"]);
	var COMMON_DOCTYPES = [
		"AMM",
		"IPC",
		"TSM",
		"SRM"
	];
	var searchInput = () => document.querySelector("#libraryContent adns-searchbar input.searchBarFullWidth");
	var searchButton = () => document.querySelector("#libraryContent adns-searchbar button[aria-label=\"Search\"]");
	var clearButton = () => document.querySelector("#libraryContent adns-searchbar button[aria-label=\"Clear\"]");
	function readLibraryQuery() {
		return searchInput()?.value.trim().toUpperCase() ?? "";
	}
	function submitLibraryQuery(text) {
		if (!text) {
			const clear = clearButton();
			if (clear) {
				clear.click();
				return;
			}
		}
		const input = searchInput();
		if (!input) return;
		input.value = text;
		input.dispatchEvent(new Event("input", { bubbles: true }));
		searchButton()?.click();
	}
	function hasSingleLibraryTab() {
		return document.querySelectorAll("#content adns-tabs-bar li").length <= 1;
	}
	function libraryBarRect() {
		const bar = document.querySelector("#content adns-tabs-bar");
		if (!bar) return null;
		const rect = bar.getBoundingClientRect();
		return {
			top: Math.round(rect.top),
			height: Math.round(rect.height)
		};
	}
	var _tmpl$$3 = template(`<div class="anx-lib-quick pointer-events-none fixed z-[6] flex items-center gap-1.5 overflow-x-auto border-b border-[#d5dde6] bg-white/95 px-2.5 backdrop-blur"><button type=button>全部`);
	var _tmpl$2$1 = template(`<button type=button>`);
	var chip = (on) => `pointer-events-auto flex h-[32px] shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition-colors ${on ? "border-[#1c3e71] bg-[#1c3e71] text-white" : "border-[#c5d0dd] bg-white text-[#1c3e71] active:bg-[#e8eef6]"}`;
	function LibraryQuickFilter(props) {
		var _el$ = _tmpl$$3();
		var _el$2 = _el$.firstChild;
		_el$2._$$click = () => props.onSelect("");
		insert(_el$, () => {
			return COMMON_DOCTYPES.map((code) => (() => {
				var _el$3 = _tmpl$2$1();
				_el$3._$$click = () => props.onSelect(code);
				insert(_el$3, code);
				effect(() => readShallow(chip(props.active === code)), (_v$, _$p) => {
					className(_el$3, _v$, _$p);
				});
				return _el$3;
			})());
		}, null);
		effect(() => {
			return {
				e: `${props.vv.left}px`,
				t: `${props.top}px`,
				a: `${props.vv.width}px`,
				o: `${props.height}px`,
				i: readShallow(chip(!props.active))
			};
		}, ({ e, t, a, o, i }, _p$) => {
			e !== _p$?.e && setStyleProperty(_el$, "left", e);
			t !== _p$?.t && setStyleProperty(_el$, "top", t);
			a !== _p$?.a && setStyleProperty(_el$, "width", a);
			o !== _p$?.o && setStyleProperty(_el$, "height", o);
			className(_el$2, i, _p$?.i);
		});
		return _el$;
	}
	delegateEvents(["click"]);
	var _tmpl$$2 = template(`<button type=button class="anx-tbs-toggle pointer-events-auto fixed z-[8] flex h-[36px] -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/25 bg-[#101c2d]/95 px-3 text-[12px] text-[#eef4fb] shadow-[0_6px_20px_rgba(0,0,0,.45)] backdrop-blur active:scale-95"><svg viewBox="0 0 24 24"class="h-[16px] w-[16px]"fill=none stroke=currentColor stroke-width=1.8 stroke-linecap=round stroke-linejoin=round aria-hidden=true><path d="M4 5h16l-6 7v5l-4 2v-7L4 5Z"></path></svg><span>`);
	function TbsSearchToggle(props) {
		const left = () => props.vv.left + props.vv.width / 2;
		const top = () => props.vv.top + 6;
		var _el$ = _tmpl$$2();
		var _el$3 = _el$.firstChild.nextSibling;
		addEvent(_el$, "click", props.onToggle, true);
		insert(_el$3, () => {
			return props.collapsed ? "搜索条件" : "收起搜索";
		});
		effect(() => {
			return {
				e: props.collapsed ? "展开搜索条件" : "收起搜索条件",
				t: props.collapsed ? "false" : "true",
				a: `${left()}px`,
				o: `${top()}px`
			};
		}, ({ e, t, a, o }, _p$) => {
			e !== _p$?.e && setAttribute(_el$, "aria-label", e);
			t !== _p$?.t && setAttribute(_el$, "aria-expanded", t);
			a !== _p$?.a && setStyleProperty(_el$, "left", a);
			o !== _p$?.o && setStyleProperty(_el$, "top", o);
		});
		return _el$;
	}
	delegateEvents(["click"]);
	var _tmpl$$1 = template(`<div class="anx-favorites pointer-events-auto fixed z-[10]"><div class="absolute inset-0 bg-black/45"role=button tabindex=-1 aria-label=关闭收藏夹></div><section class="absolute right-0 bottom-0 left-0 flex max-h-[78%] flex-col overflow-hidden rounded-t-2xl border border-white/15 bg-[#0d1827] shadow-[0_-18px_48px_rgba(0,0,0,.55)]"><header class="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3"><div class="flex items-center gap-2"><svg viewBox="0 0 24 24"class="h-[18px] w-[18px] text-[#ffab40]"fill=currentColor aria-hidden=true><path d="m12 2.8 2.8 5.7 6.3.9-4.5 4.4 1 6.2-5.6-2.9-5.6 2.9 1-6.2L2.9 9.4l6.3-.9L12 2.8Z"></path></svg><span class="text-[15px] font-semibold text-[#eef4fb]">收藏夹</span><span class="text-[11px] text-slate-400"></span></div><button type=button class="flex h-[32px] w-[32px] items-center justify-center rounded-full border border-white/15 text-[18px] leading-none text-slate-300 active:bg-white/10"aria-label=关闭收藏夹>×</button></header><div class="flex shrink-0 items-center gap-2 border-b border-white/10 px-4 py-2.5"><button type=button><span class="text-[18px] leading-none">＋</span>收藏当前页</button><span class="text-[10.5px] leading-tight text-slate-500"></span></div><div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2">`);
	var _tmpl$2 = template(`<div class="flex h-full flex-col items-center justify-center gap-2 px-6 text-center"><span class="text-[28px] text-slate-600">☆</span><p class="text-[12.5px] leading-relaxed text-slate-400">还没有收藏。打开手册页，点上面的“收藏当前页”。`);
	var _tmpl$3 = template(`<div class=mb-2><div class="px-1 py-1.5 text-[12px] font-semibold text-[#9fc0e8]">`);
	var _tmpl$4 = template(`<div class=mb-1.5><div class="px-1 py-1 text-[10.5px] font-semibold tracking-[0.08em] text-slate-500 uppercase">`);
	var _tmpl$5 = template(`<div class=mb-1.5><div class="px-1 py-0.5 text-[10.5px] text-slate-500">ATA <!><!>`);
	var _tmpl$6 = template(`<div class="mb-1 flex items-start gap-2 rounded-xl border border-white/10 bg-[#132235] px-2.5 py-2"role=button tabindex=0><span class="mt-0.5 shrink-0 rounded-md bg-[#2f7fd8]/25 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#bcdcff]"></span><span class="min-w-0 flex-1 text-[12px] leading-snug break-words text-[#e6eef8]"></span><button type=button class="mt-0.5 flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full text-[15px] leading-none text-slate-500 active:bg-white/10"aria-label=删除收藏>×`);
	function groupFavorites(favorites) {
		const aircrafts = new Map();
		for (const favorite of favorites) {
			const aircraft = favorite.aircraft || "未指定飞机";
			const doctype = favorite.doctype || "其他";
			const chapter = favorite.chapter || "未分类";
			let doctypes = aircrafts.get(aircraft);
			if (!doctypes) {
				doctypes = new Map();
				aircrafts.set(aircraft, doctypes);
			}
			let chapters = doctypes.get(doctype);
			if (!chapters) {
				chapters = new Map();
				doctypes.set(doctype, chapters);
			}
			const list = chapters.get(chapter) ?? [];
			list.push(favorite);
			chapters.set(chapter, list);
		}
		return [...aircrafts.entries()].map(([aircraft, doctypes]) => ({
			aircraft,
			doctypes: [...doctypes.entries()].map(([doctype, chapters]) => ({
				doctype,
				chapters: [...chapters.entries()].map(([chapter, items]) => ({
					chapter,
					full: items.find((item) => item.chapterFull)?.chapterFull ?? "",
					items
				}))
			}))
		}));
	}
	function FavoritesPanel(props) {
		const groups = () => groupFavorites(props.favorites);
		const count = () => props.favorites.length;
		var _el$ = _tmpl$$1();
		var _el$2 = _el$.firstChild;
		var _el$3 = _el$2.nextSibling;
		var _el$4 = _el$3.firstChild;
		var _el$5 = _el$4.firstChild;
		var _el$8 = _el$5.firstChild.nextSibling.nextSibling;
		var _el$9 = _el$5.nextSibling;
		var _el$10 = _el$4.nextSibling;
		var _el$11 = _el$10.firstChild;
		var _el$12 = _el$11.nextSibling;
		var _el$13 = _el$10.nextSibling;
		addEvent(_el$2, "click", props.onClose, true);
		_el$3._$$click = (event) => event.stopPropagation();
		insert(_el$8, count);
		addEvent(_el$9, "click", props.onClose, true);
		addEvent(_el$11, "click", props.onAdd, true);
		insert(_el$12, () => {
			return props.canAdd ? "按飞机 / 手册 / 章节分组" : "打开手册页后可收藏";
		});
		insert(_el$13, (() => {
			var _c$ = memo(() => {
				return count() > 0;
			});
			return () => {
				return _c$() ? createComponent(For, {
					get each() {
						return groups();
					},
					children: (aircraft) => (() => {
						var _el$15 = _tmpl$3();
						var _el$16 = _el$15.firstChild;
						insert(_el$16, () => {
							return aircraft.aircraft;
						});
						insert(_el$15, createComponent(For, {
							get each() {
								return aircraft.doctypes;
							},
							children: (doctype) => (() => {
								var _el$17 = _tmpl$4();
								var _el$18 = _el$17.firstChild;
								insert(_el$18, () => {
									return doctype.doctype;
								});
								insert(_el$17, createComponent(For, {
									get each() {
										return doctype.chapters;
									},
									children: (chapter) => (() => {
										var _el$19 = _tmpl$5();
										var _el$20 = _el$19.firstChild;
										var _el$22 = _el$20.firstChild.nextSibling;
										var _el$23 = _el$22.nextSibling;
										insert(_el$20, () => {
											return chapter.chapter;
										}, _el$22);
										insert(_el$20, (() => {
											var _c$2 = memo(() => {
												return !!chapter.full;
											});
											return () => {
												return _c$2() ? ` · ${chapter.full}` : "";
											};
										})(), _el$23);
										insert(_el$19, createComponent(For, {
											get each() {
												return chapter.items;
											},
											children: (favorite) => (() => {
												var _el$24 = _tmpl$6();
												var _el$25 = _el$24.firstChild;
												var _el$26 = _el$25.nextSibling;
												var _el$27 = _el$26.nextSibling;
												_el$24._$$keydown = (event) => {
													if (event.key === "Enter" || event.key === " ") {
														event.preventDefault();
														props.onOpen(favorite.href);
													}
												};
												_el$24._$$click = () => props.onOpen(favorite.href);
												insert(_el$25, () => {
													return chapter.chapter;
												});
												insert(_el$26, () => {
													return favorite.title;
												});
												_el$27._$$click = (event) => {
													event.stopPropagation();
													props.onDelete(favorite.id);
												};
												return _el$24;
											})()
										}), null);
										return _el$19;
									})()
								}), null);
								return _el$17;
							})()
						}), null);
						return _el$15;
					})()
				}) : _tmpl$2();
			};
		})());
		effect(() => {
			return {
				e: `${props.vv.left}px`,
				t: `${props.vv.top}px`,
				a: `${props.vv.width}px`,
				o: `${props.vv.height}px`,
				i: `flex h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border text-[12.5px] font-medium active:scale-[0.99] ${props.canAdd ? "border-[#2f7fd8]/60 bg-[#2f7fd8]/20 text-[#dcebff]" : "border-white/10 bg-white/5 text-slate-500"}`,
				n: !props.canAdd
			};
		}, ({ e, t, a, o, i, n }, _p$) => {
			e !== _p$?.e && setStyleProperty(_el$, "left", e);
			t !== _p$?.t && setStyleProperty(_el$, "top", t);
			a !== _p$?.a && setStyleProperty(_el$, "width", a);
			o !== _p$?.o && setStyleProperty(_el$, "height", o);
			className(_el$11, i, _p$?.i);
			n !== _p$?.n && setAttribute(_el$11, "disabled", n);
		});
		return _el$;
	}
	delegateEvents(["click", "keydown"]);
	function adaptContent() {
		const viewer = document.getElementById("viewerContent");
		if (!viewer) return;
		viewer.classList.add("anx-content-ready");
		for (const img of Array.from(viewer.querySelectorAll("img"))) {
			if (!img.hasAttribute("loading")) img.loading = "lazy";
			if (!img.hasAttribute("decoding")) img.decoding = "async";
			if (Number(img.getAttribute("width") || 0) > 900) {
				img.removeAttribute("width");
				img.style.maxWidth = "100%";
				img.style.height = "auto";
			}
		}
		for (const svg of Array.from(viewer.querySelectorAll("svg"))) if (!svg.hasAttribute("viewBox")) {
			svg.style.maxWidth = "100%";
			svg.style.height = "auto";
		}
	}
	function scheduleContentAdapt() {
		window.setTimeout(adaptContent, 350);
		window.setTimeout(adaptContent, 1200);
		window.setTimeout(adaptContent, 2500);
	}
	var installed$2 = false;
	function installRequestHook() {
		if (installed$2) return;
		installed$2 = true;
		try {
			ajaxHooker.filter([{ url: /\/airnavx\// }]);
			ajaxHooker.hook((request) => {
				const url = request.url || "";
				if (!url.includes("/airnavx/")) return;
				if (/itemType=DATAMODULE/i.test(url)) {
					closeDrawers();
					scheduleContentAdapt();
				} else if (/\/document\/|\/library\//i.test(url)) scheduleContentAdapt();
			});
		} catch (error) {
			console.warn("[AirNavX] ajaxHooker 初始化失败：", error);
		}
	}
	function adaptSearchPage() {
		const bar = document.querySelector("adns-searchbar");
		if (!bar) return;
		bar.style.setProperty("margin", "0", "important");
		bar.style.setProperty("width", "100%", "important");
		bar.style.setProperty("max-width", "100%", "important");
		bar.style.setProperty("align-self", "stretch", "important");
		const form = bar.querySelector("form");
		if (form) {
			form.style.setProperty("width", "100%", "important");
			form.style.setProperty("max-width", "100%", "important");
		}
		const input = bar.querySelector("input.searchBarFullWidth");
		if (input) {
			input.style.setProperty("flex", "1 1 auto", "important");
			input.style.setProperty("min-width", "0", "important");
			input.style.setProperty("width", "auto", "important");
			input.style.setProperty("font-size", "16px", "important");
		}
	}
	function installSearchResultsAutoClose(close) {
		const onClick = (event) => {
			if (!document.documentElement.classList.contains("anx-search-results-open")) return;
			const target = event.target instanceof Element ? event.target : null;
			if (!target) return;
			if (target.closest(".contentResult .md-card, .contentResult adns-data-module")) window.setTimeout(close, 250);
		};
		document.addEventListener("click", onClick, true);
		return () => document.removeEventListener("click", onClick, true);
	}
	function installSearchFix() {
		adaptSearchPage();
		const observer = new MutationObserver(() => adaptSearchPage());
		observer.observe(document.body, {
			childList: true,
			subtree: true
		});
		const timer = window.setInterval(adaptSearchPage, 1500);
		return () => {
			observer.disconnect();
			window.clearInterval(timer);
		};
	}
	function installMaximizeImageDrawer(open) {
		const onClick = (event) => {
			if (!document.documentElement.classList.contains("anx-page-maximize")) return;
			const target = event.target instanceof Element ? event.target : null;
			if (!target) return;
			const link = target.closest("#viewerContent .link, #viewerContent a, #viewerContent [class*='link'], #viewerContent [ng-click*='illus']");
			if (!link) return;
			const text = (link.textContent || "").trim();
			if (!/Figure|Illustration|SHEET/i.test(text)) return;
			window.setTimeout(() => {
				if (document.documentElement.classList.contains("anx-page-maximize")) open();
			}, 350);
		};
		document.addEventListener("click", onClick, true);
		return () => document.removeEventListener("click", onClick, true);
	}
	var STORAGE_KEY = "anx:favorites:v1";
	function normalize(raw) {
		if (!Array.isArray(raw)) return [];
		return raw.filter((item) => !!item && typeof item === "object").map((item) => ({
			id: String(item.id ?? ""),
			aircraft: String(item.aircraft ?? "未指定飞机"),
			doctype: String(item.doctype ?? "其他"),
			chapter: String(item.chapter ?? "未分类"),
			chapterFull: String(item.chapterFull ?? ""),
			title: String(item.title ?? ""),
			href: String(item.href ?? ""),
			addedAt: Number(item.addedAt ?? 0) || 0
		})).filter((item) => item.id && item.href && item.title).sort((a, b) => b.addedAt - a.addedAt);
	}
	function loadFavorites() {
		let raw;
		try {
			raw = _GM_getValue(STORAGE_KEY);
		} catch {}
		if (raw === void 0 || raw === null || raw === "") try {
			raw = localStorage.getItem(STORAGE_KEY);
		} catch {}
		let parsed = raw;
		if (typeof raw === "string") try {
			parsed = JSON.parse(raw);
		} catch {
			parsed = void 0;
		}
		return normalize(parsed);
	}
	function saveFavorites(favorites) {
		const raw = JSON.stringify(favorites);
		try {
			_GM_setValue(STORAGE_KEY, raw);
		} catch {}
		try {
			localStorage.setItem(STORAGE_KEY, raw);
		} catch {}
	}
	function readAircraftNumber() {
		const contextText = [
			document.querySelector(".breadcrumb")?.textContent,
			document.querySelector("adns-menu")?.textContent,
			document.querySelector("#context")?.textContent
		].filter(Boolean).join(" ").replace(/\s+/g, " ");
		const byMsn = `${contextText} ${(document.body?.innerText ?? "").replace(/\s+/g, " ")}`.match(/MSN:\s*\d+\s*-\s*([A-Z0-9-]{3,12})\s*-\s*FSN/i);
		if (byMsn) return byMsn[1];
		const byChip = contextText.match(/\b\d{4,6}\s+([A-Z]{1,2}-?[A-Z0-9]{3,5})\s*-\s*\d+/);
		if (byChip) return byChip[1];
		return new URLSearchParams(location.search).get("tailNumber") || "";
	}
	function canFavoriteCurrentPage() {
		return /\/airnavx\/(document|maximize)/.test(location.pathname);
	}
	function favoriteFromPage() {
		if (!canFavoriteCurrentPage()) return null;
		const title = (document.title || document.querySelector("#illustration-title")?.textContent || "").replace(/\s+/g, " ").trim();
		if (!title) return null;
		const params = new URLSearchParams(location.search);
		const parts = (params.get("wc") || "").split(";");
		const pick = (prefix) => parts.find((part) => part.toLowerCase().startsWith(prefix))?.slice(prefix.length) || "";
		const aircraft = readAircraftNumber() || "未指定飞机";
		const doctype = (params.get("doctype") || pick("doctype:") || title.split(" - ")[0] || "其他").toUpperCase();
		const chapter = title.match(/(\d{2})-(\d{2})-(\d{2})/);
		const chapterFull = chapter ? `${chapter[1]}-${chapter[2]}-${chapter[3]}` : "";
		return {
			id: params.get("itemId") || location.href,
			aircraft,
			doctype,
			chapter: chapter ? chapter[1] : "未分类",
			chapterFull,
			title,
			href: location.href,
			addedAt: Date.now()
		};
	}
	var captured = new Map();
	var textGesture = false;
	var installed$1 = false;
	function isMaximizeLayout() {
		return !!document.querySelector(".maximize-fragment-holder, .main-illus, [class*=\"maximize-fragment\"]");
	}
	function isTextTarget(target) {
		if (!(target instanceof Element)) return false;
		if (!isMaximizeLayout()) return false;
		if (target.closest(".main-illus, .panel-illus, [class*=\"illus\"]")) return false;
		return !!target.closest("#viewerContent, .maximize-fragment-holder");
	}
	function releaseAllCaptures() {
		let released = 0;
		for (const [pointerId, element] of [...captured]) try {
			const target = element;
			if (target.hasPointerCapture?.(pointerId)) {
				target.releasePointerCapture?.(pointerId);
				released++;
			}
		} catch {}
		captured.clear();
		return released;
	}
	function unlockTouch() {
		releaseAllCaptures();
		const html = document.documentElement;
		const body = document.body;
		const viewer = document.getElementById("viewerContent");
		html.style.setProperty("touch-action", "manipulation", "important");
		body?.style.setProperty("touch-action", "manipulation", "important");
		viewer?.style.setProperty("touch-action", "pan-x pan-y", "important");
		window.setTimeout(() => {
			html.style.removeProperty("touch-action");
			body?.style.removeProperty("touch-action");
			viewer?.style.removeProperty("touch-action");
		}, 160);
	}
	function installTouchFixes() {
		if (installed$1) return () => void 0;
		installed$1 = true;
		const onGotCapture = (event) => {
			const pointer = event;
			if (pointer.target instanceof Element) captured.set(pointer.pointerId, pointer.target);
		};
		const onLostCapture = (event) => {
			const pointer = event;
			captured.delete(pointer.pointerId);
		};
		const finish = () => {
			const wasText = textGesture;
			textGesture = false;
			if (wasText || isMaximizeLayout()) releaseAllCaptures();
		};
		const start = (event) => {
			textGesture = isTextTarget(event.target);
			if (textGesture) releaseAllCaptures();
		};
		const move = (event) => {
			if (textGesture) event.stopPropagation();
		};
		document.addEventListener("gotpointercapture", onGotCapture, true);
		document.addEventListener("lostpointercapture", onLostCapture, true);
		window.addEventListener("pointerdown", start, true);
		window.addEventListener("touchstart", start, true);
		window.addEventListener("pointermove", move, true);
		window.addEventListener("touchmove", move, true);
		window.addEventListener("pointerup", finish, true);
		window.addEventListener("pointercancel", finish, true);
		window.addEventListener("touchend", finish, true);
		window.addEventListener("touchcancel", finish, true);
		return () => {
			document.removeEventListener("gotpointercapture", onGotCapture, true);
			document.removeEventListener("lostpointercapture", onLostCapture, true);
			window.removeEventListener("pointerdown", start, true);
			window.removeEventListener("touchstart", start, true);
			window.removeEventListener("pointermove", move, true);
			window.removeEventListener("touchmove", move, true);
			window.removeEventListener("pointerup", finish, true);
			window.removeEventListener("pointercancel", finish, true);
			window.removeEventListener("touchend", finish, true);
			window.removeEventListener("touchcancel", finish, true);
			captured.clear();
			installed$1 = false;
		};
	}
	var TAP_SLOP = 12;
	var TAP_MS = 800;
	var SUPPRESS_MS = 600;
	var ACTIONABLE = "button, [role=\"button\"], a[href], summary";
	var HIJACKS_CLICKS = /ipad|iphone|ipod|android/i.test(navigator.userAgent);
	var lastTap = null;
	function innermost(event) {
		const node = event.composedPath?.()[0] ?? event.target;
		return node instanceof Element ? node : null;
	}
	function actionable(node) {
		const el = node?.closest?.(ACTIONABLE) ?? null;
		if (!el || el.closest(".anx-joy")) return null;
		return el.closest("[data-anx-tap=\"none\"]") ? null : el;
	}
	var installed = false;
	function installTapFix() {
		if (installed) return () => void 0;
		const app = document.getElementById("anx-root")?.shadowRoot?.getElementById("anx-app");
		if (!app) return () => void 0;
		installed = true;
		let press = null;
		const onPointerDown = (event) => {
			if (event.pointerType === "mouse" && !HIJACKS_CLICKS) {
				press = null;
				return;
			}
			if (event.pointerType === "mouse" && event.button !== 0) {
				press = null;
				return;
			}
			const target = actionable(innermost(event));
			press = target ? {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				time: performance.now(),
				target
			} : null;
		};
		const onPointerUp = (event) => {
			const start = press;
			press = null;
			if (!start || event.pointerId !== start.id) return;
			if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) return;
			if (performance.now() - start.time > TAP_MS) return;
			if (actionable(innermost(event)) !== start.target) return;
			lastTap = {
				x: event.clientX,
				y: event.clientY,
				time: performance.now()
			};
			start.target.click();
		};
		const onClickCapture = (event) => {
			const tap = lastTap;
			if (!tap || !event.isTrusted) return;
			if (performance.now() - tap.time > SUPPRESS_MS) {
				lastTap = null;
				return;
			}
			if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP) return;
			lastTap = null;
			event.preventDefault();
			event.stopImmediatePropagation();
		};
		const onCancel = () => {
			press = null;
		};
		app.addEventListener("pointerdown", onPointerDown, true);
		app.addEventListener("pointerup", onPointerUp, true);
		app.addEventListener("pointercancel", onCancel, true);
		app.addEventListener("click", onClickCapture, true);
		return () => {
			app.removeEventListener("pointerdown", onPointerDown, true);
			app.removeEventListener("pointerup", onPointerUp, true);
			app.removeEventListener("pointercancel", onCancel, true);
			app.removeEventListener("click", onClickCapture, true);
			lastTap = null;
			installed = false;
		};
	}
	var PAGE_CLASS = {
		document: "anx-page-document",
		"document-search": "anx-page-document-search",
		maximize: "anx-page-maximize",
		search: "anx-page-search",
		library: "anx-page-library",
		troubleshooting: "anx-page-troubleshooting",
		other: "anx-page-other"
	};
	var ALL_CLASSES = Object.values(PAGE_CLASS);
	function detectPageKind(href = location.href) {
		try {
			const path = new URL(href).pathname;
			if (path.includes("/airnavx/maximize")) return "maximize";
			if (path.includes("/airnavx/document") && path.includes("/search")) return "document-search";
			if (path.includes("/airnavx/document")) return "document";
			if (path.includes("/airnavx/search")) return "search";
			if (path.includes("/airnavx/troubleshooting")) return "troubleshooting";
			if (path.includes("/airnavx/library")) return "library";
		} catch {}
		return "other";
	}
	function applyPageKind(kind = detectPageKind()) {
		const html = document.documentElement;
		for (const cls of ALL_CLASSES) html.classList.remove(cls);
		html.classList.add(PAGE_CLASS[kind]);
		html.dataset.anxPage = kind;
		return kind;
	}
	function installRouteWatcher(onChange) {
		let last = applyPageKind();
		const check = () => {
			const kind = detectPageKind();
			if (kind === last) return;
			last = kind;
			applyPageKind(kind);
			onChange?.(kind);
		};
		const interval = window.setInterval(check, 500);
		window.addEventListener("popstate", check);
		window.addEventListener("hashchange", check);
		return () => {
			window.clearInterval(interval);
			window.removeEventListener("popstate", check);
			window.removeEventListener("hashchange", check);
		};
	}
	var _tmpl$ = template(`<div class="anx-toast pointer-events-none fixed z-[9] -translate-x-1/2 rounded-full border border-white/15 bg-[#08101c]/95 px-4 py-2 text-[12.5px] whitespace-nowrap text-white shadow-[0_8px_24px_rgba(0,0,0,.45)]">`);
	function App() {
		const [settings, setSettings] = createSignal(loadSettings() ?? DEFAULT_SETTINGS);
		const [vv, setVv] = createSignal(readViewport());
		const [mobile, setMobile] = createSignal(false);
		const [pageKind, setPageKind] = createSignal(detectPageKind());
		const [panelOpen, setPanelOpen] = createSignal(false);
		const [dockOpen, setDockOpen] = createSignal(false);
		const [imageOpen, setImageOpenSignal] = createSignal(false);
		const [hasImage, setHasImage] = createSignal(false);
		const [searchDetail, setSearchDetail] = createSignal(false);
		const [overviewOpen, setOverviewOpen] = createSignal(false);
		const [tbsCollapsed, setTbsCollapsed] = createSignal(true);
		const [keyboardOpen, setKeyboardOpen] = createSignal(false);
		const [favorites, setFavorites] = createSignal(loadFavorites());
		const [favoritesOpen, setFavoritesOpen] = createSignal(false);
		const [resultsOpen, setResultsOpenSignal] = createSignal(false);
		const [navOpen, setNavOpen] = createSignal(false);
		const [hasDialog, setHasDialog] = createSignal(false);
		const [siteOverlay, setSiteOverlay] = createSignal(false);
		const [treeOpen, setTreeOpen] = createSignal(false);
		const [contextOpen, setContextOpen] = createSignal(false);
		const [toast, setToast] = createSignal("");
		const [libQuery, setLibQuery] = createSignal("");
		const [libBar, setLibBar] = createSignal(null);
		let toastTimer = 0;
		const notify = (message) => {
			setToast(message);
			if (toastTimer) window.clearTimeout(toastTimer);
			toastTimer = window.setTimeout(() => setToast(""), 1900);
		};
		const handleAddFavorite = () => {
			const favorite = favoriteFromPage();
			if (!favorite) {
				notify("当前页面不能收藏");
				return;
			}
			if (favorites().some((item) => item.id === favorite.id)) {
				notify("已经收藏过了");
				return;
			}
			const next = [favorite, ...favorites()];
			setFavorites(next);
			saveFavorites(next);
			notify("已收藏");
		};
		const handleDeleteFavorite = (id) => {
			const next = favorites().filter((item) => item.id !== id);
			setFavorites(next);
			saveFavorites(next);
			notify("已取消收藏");
		};
		const handleOpenFavorite = (href) => {
			setFavoritesOpen(false);
			window.location.assign(href);
		};
		const applyMode = (next) => {
			const isMobile = resolveMobileMode(next);
			installViewportMeta(isMobile, next.pageScale);
			applyMobileLayout(isMobile);
			setMobile(isMobile);
			if (!isMobile) undockDialogs();
		};
		const update = (patch) => {
			const next = {
				...settings(),
				...patch
			};
			setSettings(next);
			saveSettings(next);
			if (patch.forceMode !== void 0) applyMode(next);
		};
		const handleCloseDialog = () => {
			const closed = closeVisibleDialogs();
			notify(closed ? `已关闭 ${closed} 个弹窗` : "没有找到可关闭的弹窗");
		};
		const handleRefitDialog = () => {
			if (refitDialogs()) notify("弹窗已固定到屏幕中央");
			else notify("当前没有弹窗");
		};
		const handleUnlockTouch = () => {
			unlockTouch();
			notify("已释放触摸锁定，可以继续滑动");
		};
		const handleRecenterImage = () => {
			const rect = vv();
			const ok = resetIllustrationAtPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
			notify(ok ? "图片已回到窗口中央" : "当前没有可回中的图片");
		};
		const handleToggleTree = () => {
			const open = toggleTree();
			setTreeOpen(open);
			setContextOpen(false);
			if (open) {
				setPanelOpen(false);
				setDockOpen(false);
				setNavOpen(false);
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
			}
		};
		const handleToggleContext = () => {
			const open = toggleContext();
			setContextOpen(open);
			setTreeOpen(false);
			if (open) {
				setPanelOpen(false);
				setDockOpen(false);
				setNavOpen(false);
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
			}
		};
		const handleCloseDrawers = () => {
			closeDrawers();
			setTreeOpen(false);
			setContextOpen(false);
		};
		const applyImageOpen = (open) => {
			setImageOpenSignal(open);
			setImageOpen(open);
			if (open) {
				setPanelOpen(false);
				setDockOpen(false);
				setNavOpen(false);
			}
			notify(open ? "图片抽屉已打开；长按“收起图片”可拖动" : "图片抽屉已收起");
		};
		const resetImageDrawer = () => {
			setImageOpenSignal(false);
			setImageOpen(false);
		};
		const handleToggleImage = () => applyImageOpen(!imageOpen());
		const refreshHasImage = () => {
			if (pageKind() !== "maximize") {
				setHasImage(false);
				return;
			}
			const rect = (document.querySelector("#maximizeIllustration #main-illus")?.querySelector("svg, img, canvas"))?.getBoundingClientRect();
			const title = document.querySelector("#illustration-title")?.textContent?.trim();
			setHasImage(!!(rect && rect.width > 24 && rect.height > 24) || !!title);
		};
		const refreshSearchDetail = () => {
			if (pageKind() !== "search") {
				setSearchDetail(false);
				setSearchDetailMode(false);
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
				return;
			}
			const right = document.getElementById("rightContainer");
			const viewer = right?.querySelector("#viewerContent, .viewer-holder");
			const has = !!right && !!viewer && right.getBoundingClientRect().width > 40;
			setSearchDetail(has);
			setSearchDetailMode(has);
			const panel = document.getElementById("searchPanel");
			if (panel) document.documentElement.style.setProperty("--anx-search-top", `${Math.round(panel.getBoundingClientRect().top)}px`);
			if (!has) {
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
			}
		};
		const handleToggleResults = () => {
			const open = !resultsOpen();
			setResultsOpenSignal(open);
			setSearchResultsOpen(open);
			if (open) {
				setPanelOpen(false);
				setDockOpen(false);
				setContextOpen(false);
				setTreeOpen(false);
				setNavOpen(false);
				closeDrawers();
			}
		};
		createEffect(() => pageKind() === "troubleshooting" && tbsCollapsed(), (collapsed) => {
			document.documentElement.classList.toggle("anx-tbs-collapsed", collapsed);
		});
		const navTo = (path) => {
			setNavOpen(false);
			window.location.assign(path);
		};
		const navClick = (selector) => {
			const el = document.querySelector(selector);
			if (el) el.click();
		};
		const handleNavHelp = () => {
			setNavOpen(false);
			navClick("adns-navbar a[href*=\"Help_Centre\"]");
		};
		const handleNavLogout = () => {
			setNavOpen(false);
			navClick("adns-navbar a[aria-label=\"Logout\"]");
		};
		const handleToggleLayout = () => {
			const next = mobile() ? "desktop" : "mobile";
			update({ forceMode: next });
			setTreeOpen(false);
			setContextOpen(false);
			setDockOpen(false);
			setNavOpen(false);
			notify(next === "mobile" ? "已切到移动布局" : "已切到桌面布局");
		};
		const [dockDragging, setDockDragging] = createSignal(false);
		const [dragLift, setDragLift] = createSignal(0);
		const DOCK_TOP = 60;
		const clampLift = (lift) => clamp(lift, 0, Math.max(0, vv().height - 146 - DOCK_TOP));
		const dockLift = () => clampLift(dockDragging() ? dragLift() : settings().dockLift);
		const handleDockDragStart = () => {
			setDockOpen(false);
			setDragLift(dockLift());
			setDockDragging(true);
			notify("上下拖动，松手停在这里");
		};
		const handleDockDragEnd = () => {
			const lift = clampLift(dragLift());
			setDockDragging(false);
			setDragLift(0);
			update({ dockLift: lift < 8 ? 0 : Math.round(lift) });
		};
		const handlePageScale = (scale) => {
			if (scale === settings().pageScale) return;
			update({ pageScale: scale });
			notify("正在按新的大小重新加载…");
			window.setTimeout(() => window.location.reload(), 500);
		};
		const handleLibFilter = (code) => {
			const next = libQuery() === code ? "" : code;
			submitLibraryQuery(next);
			setLibQuery(next);
		};
		const refreshLibrary = () => {
			setLibQuery(readLibraryQuery());
			if (!mobile() || pageKind() !== "library" || !hasSingleLibraryTab()) {
				setLibBar(null);
				return;
			}
			setLibBar(libraryBarRect());
		};
		onSettled(() => {
			applyPageKind();
			applyMode(settings());
			setTreeOpen(isTreeOpen());
			setContextOpen(isContextOpen());
			const stopViewport = watchViewport(setVv);
			const stopDialogs = installDialogWatcher((has, overlay) => {
				setHasDialog(has);
				setSiteOverlay(overlay);
				if (has) setNavOpen(false);
			});
			const stopTouch = installTouchFixes();
			const stopTap = installTapFix();
			const isTextEntry = (el) => !!el?.closest("input:not([type=\"button\"]):not([type=\"submit\"]):not([type=\"checkbox\"]):not([type=\"radio\"]):not([type=\"range\"]):not([type=\"file\"]), textarea, [contenteditable]:not([contenteditable=\"false\"])");
			const onFocusIn = (event) => {
				if (isTextEntry(event.target)) setKeyboardOpen(true);
			};
			const onFocusOut = () => {
				window.setTimeout(() => setKeyboardOpen(isTextEntry(document.activeElement)), 120);
			};
			const onViewportResize = () => {
				const vv = window.visualViewport;
				if (!vv) return;
				if (keyboardOpen() && vv.height > window.innerHeight - 80) setKeyboardOpen(false);
			};
			document.addEventListener("focusin", onFocusIn, true);
			document.addEventListener("focusout", onFocusOut, true);
			window.visualViewport?.addEventListener("resize", onViewportResize);
			const stopRowTap = installDialogRowTap();
			const stopLinkFollow = installLinkFollow(() => notify("链接还没准备好，请再点一次"));
			const stopSearch = installSearchFix();
			const stopResultsAutoClose = installSearchResultsAutoClose(() => {
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
			});
			const stopMaximize = installMaximizeImageDrawer(() => applyImageOpen(true));
			const stopRoute = installRouteWatcher((kind) => {
				setPageKind(kind);
				setTbsCollapsed(true);
				setKeyboardOpen(false);
				setFavoritesOpen(false);
				setTreeOpen(false);
				setContextOpen(false);
				setDockOpen(false);
				setNavOpen(false);
				resetImageDrawer();
				setSearchDetail(false);
				setSearchDetailMode(false);
				setResultsOpenSignal(false);
				setSearchResultsOpen(false);
				refreshHasImage();
				refreshSearchDetail();
				refreshLibrary();
				scheduleContentAdapt();
			});
			const hasImageTimer = window.setInterval(refreshHasImage, 800);
			const searchDetailTimer = window.setInterval(refreshSearchDetail, 500);
			const libraryTimer = window.setInterval(refreshLibrary, 800);
			refreshHasImage();
			refreshSearchDetail();
			refreshLibrary();
			installRequestHook();
			const onOverview = (event) => {
				setOverviewOpen(!!event.detail);
			};
			window.addEventListener("anx-overview-change", onOverview);
			setOverviewOpen(document.documentElement.classList.contains("anx-overview-open"));
			elmGetter.get("#viewerContent", document, 1e4).then((el) => {
				if (el) scheduleContentAdapt();
			});
			try {
				_GM_registerMenuCommand("AirNavX 增强设置", () => setPanelOpen(true));
			} catch {}
			const onKeyDown = (event) => {
				if (event.key !== "Escape") return;
				if (panelOpen()) {
					setPanelOpen(false);
					event.stopPropagation();
				} else if (dockOpen()) {
					setDockOpen(false);
					event.stopPropagation();
				} else if (resultsOpen()) {
					setResultsOpenSignal(false);
					setSearchResultsOpen(false);
					event.stopPropagation();
				} else if (navOpen()) {
					setNavOpen(false);
					event.stopPropagation();
				} else if (treeOpen() || contextOpen()) {
					handleCloseDrawers();
					event.stopPropagation();
				}
			};
			document.addEventListener("keydown", onKeyDown, true);
			const onSubmit = (event) => {
				if (pageKind() !== "troubleshooting") return;
				if ((event.target instanceof Element ? event.target : null)?.closest("#tbsSearchBar form")) window.setTimeout(() => setTbsCollapsed(true), 500);
			};
			document.addEventListener("submit", onSubmit, true);
			onCleanup(() => {
				stopViewport();
				stopDialogs();
				stopTouch();
				stopTap();
				document.removeEventListener("focusin", onFocusIn, true);
				document.removeEventListener("focusout", onFocusOut, true);
				window.visualViewport?.removeEventListener("resize", onViewportResize);
				stopRowTap();
				stopLinkFollow();
				stopSearch();
				stopMaximize();
				stopResultsAutoClose();
				stopRoute();
				window.clearInterval(hasImageTimer);
				window.clearInterval(searchDetailTimer);
				window.clearInterval(libraryTimer);
				document.removeEventListener("keydown", onKeyDown, true);
				document.removeEventListener("submit", onSubmit, true);
				window.removeEventListener("anx-overview-change", onOverview);
				if (toastTimer) window.clearTimeout(toastTimer);
			});
		});
		const showTree = () => pageKind() === "document";
		const showContext = () => pageKind() === "document" || pageKind() === "search" || pageKind() === "library" || pageKind() === "troubleshooting";
		const showImage = () => pageKind() === "maximize";
		const showLibBar = () => mobile() && pageKind() === "library" && libBar() !== null && !panelOpen() && !navOpen() && !treeOpen() && !contextOpen();
		return [
			memo(() => {
				return memo(() => {
					return !!(settings().enabled && !contextOpen() && !treeOpen() && !resultsOpen() && !panelOpen() && !navOpen() && !keyboardOpen() && !favoritesOpen() && !overviewOpen());
				})() ? createComponent(Joystick, {
					get settings() {
						return settings();
					},
					get vv() {
						return vv();
					},
					get lift() {
						return dockLift();
					},
					get dockLeft() {
						return memo(() => {
							return !!mobile();
						})() ? !imageOpen() : mobile();
					},
					get imageMode() {
						return imageOpen();
					},
					get showGear() {
						return !mobile();
					},
					onOpenPanel: () => {
						setDockOpen(false);
						setNavOpen(false);
						setPanelOpen(true);
					},
					onRecenter: handleRecenterImage
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(hasDialog() && !panelOpen());
				})() ? createComponent(CloseFab, {
					get vv() {
						return vv();
					},
					onClose: handleCloseDialog
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && (treeOpen() || contextOpen()) && !panelOpen());
				})() ? createComponent(DrawerClose, {
					get vv() {
						return vv();
					},
					get kind() {
						return treeOpen() ? "tree" : "context";
					},
					get siteOverlay() {
						return siteOverlay();
					},
					onClose: handleCloseDrawers
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && showImage() && imageOpen());
				})() ? createComponent(ImageDrawerClose, {
					get vv() {
						return vv();
					},
					get dx() {
						return settings().imageCloseDx;
					},
					get dy() {
						return settings().imageCloseDy;
					},
					onMoveEnd: (x, y) => update({
						imageCloseDx: x,
						imageCloseDy: y
					}),
					onClose: () => applyImageOpen(false)
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && pageKind() === "search" && searchDetail() && !panelOpen() && !hasDialog() && !contextOpen() && !treeOpen() && !navOpen() && !keyboardOpen() && !favoritesOpen());
				})() ? createComponent(SearchResultsToggle, {
					get vv() {
						return vv();
					},
					get open() {
						return resultsOpen();
					},
					onToggle: handleToggleResults
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!showLibBar();
				})() ? createComponent(LibraryQuickFilter, {
					get vv() {
						return vv();
					},
					get top() {
						return libBar()?.top ?? 0;
					},
					get height() {
						return libBar()?.height ?? 51;
					},
					get active() {
						return libQuery();
					},
					onSelect: handleLibFilter
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && pageKind() === "troubleshooting" && !panelOpen() && !navOpen() && !hasDialog() && !contextOpen() && !treeOpen() && !keyboardOpen() && !favoritesOpen());
				})() ? createComponent(TbsSearchToggle, {
					get vv() {
						return vv();
					},
					get collapsed() {
						return tbsCollapsed();
					},
					onToggle: () => setTbsCollapsed((value) => !value)
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && !panelOpen() && !treeOpen() && !contextOpen() && !imageOpen() && !resultsOpen() && !navOpen() && !keyboardOpen() && !favoritesOpen());
				})() ? createComponent(SideDock, {
					get vv() {
						return vv();
					},
					get lift() {
						return dockLift();
					},
					get open() {
						return dockOpen();
					},
					get treeOpen() {
						return treeOpen();
					},
					get contextOpen() {
						return contextOpen();
					},
					get showTree() {
						return showTree();
					},
					get showContext() {
						return showContext();
					},
					get showImage() {
						return showImage();
					},
					get hasImage() {
						return hasImage();
					},
					get imageOpen() {
						return imageOpen();
					},
					onToggle: () => setDockOpen((open) => !open),
					onDragStart: handleDockDragStart,
					onDragMove: setDragLift,
					onDragEnd: handleDockDragEnd,
					onTree: handleToggleTree,
					onContext: handleToggleContext,
					onImage: handleToggleImage,
					onFavorites: () => {
						setDockOpen(false);
						setFavoritesOpen(true);
					},
					onSettings: () => {
						setDockOpen(false);
						setNavOpen(false);
						setPanelOpen(true);
					},
					onUnlock: handleUnlockTouch
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!favoritesOpen();
				})() ? createComponent(FavoritesPanel, {
					get vv() {
						return vv();
					},
					get favorites() {
						return favorites();
					},
					get canAdd() {
						return canFavoriteCurrentPage();
					},
					onAdd: handleAddFavorite,
					onDelete: handleDeleteFavorite,
					onOpen: handleOpenFavorite,
					onClose: () => setFavoritesOpen(false)
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!(mobile() && !hasDialog());
				})() ? createComponent(NavMenu, {
					get vv() {
						return vv();
					},
					get open() {
						return navOpen();
					},
					onToggle: () => {
						setDockOpen(false);
						if (!navOpen()) {
							handleCloseDrawers();
							setResultsOpenSignal(false);
							setSearchResultsOpen(false);
						}
						setNavOpen((open) => !open);
					},
					onDataSearch: () => navTo("/airnavx/search/text"),
					onLibrary: () => navTo("/airnavx/library/catalog"),
					onTroubleshooting: () => navTo("/airnavx/troubleshooting"),
					onHelp: handleNavHelp,
					onLogout: handleNavLogout
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!panelOpen();
				})() ? createComponent(Panel, {
					get settings() {
						return settings();
					},
					get vv() {
						return vv();
					},
					get mobile() {
						return mobile();
					},
					get hasDialog() {
						return hasDialog();
					},
					get treeOpen() {
						return treeOpen();
					},
					get contextOpen() {
						return contextOpen();
					},
					get showTree() {
						return showTree();
					},
					get showContext() {
						return showContext();
					},
					get showImage() {
						return showImage();
					},
					get hasImage() {
						return hasImage();
					},
					get imageOpen() {
						return imageOpen();
					},
					update,
					onPageScale: handlePageScale,
					onResetDock: () => update({ dockLift: 0 }),
					onResetImageClose: () => update({
						imageCloseDx: 0,
						imageCloseDy: 0
					}),
					onToggleImage: handleToggleImage,
					onClose: () => setPanelOpen(false),
					onToggleTree: handleToggleTree,
					onToggleContext: handleToggleContext,
					onCloseDialog: handleCloseDialog,
					onRefitDialog: handleRefitDialog,
					onUnlockTouch: handleUnlockTouch,
					onToggleLayout: handleToggleLayout
				}) : void 0;
			}),
			memo(() => {
				return memo(() => {
					return !!toast();
				})() ? (() => {
					var _el$ = _tmpl$();
					insert(_el$, toast);
					effect(() => {
						return {
							e: `${vv().left + vv().width / 2}px`,
							t: `${vv().top + vv().height - 104}px`
						};
					}, ({ e, t }, _p$) => {
						e !== _p$?.e && setStyleProperty(_el$, "left", e);
						t !== _p$?.t && setStyleProperty(_el$, "top", t);
					});
					return _el$;
				})() : void 0;
			})
		];
	}
	var styles_default = "/*! tailwindcss v4.3.5 | MIT License | https://tailwindcss.com */\n@layer properties{@supports (((-webkit-hyphens:none)) and (not (margin-trim:block))) or ((-moz-orient:inline) and (not (color:rgb(from red r g b)))){*,:before,:after{--tw-translate-x:0;--tw-translate-y:0;--tw-translate-z:0;--tw-scale-x:1;--tw-scale-y:1;--tw-scale-z:1;--tw-rotate-x:initial;--tw-rotate-y:initial;--tw-rotate-z:initial;--tw-skew-x:initial;--tw-skew-y:initial;--tw-border-style:solid;--tw-leading:initial;--tw-font-weight:initial;--tw-tracking:initial;--tw-ordinal:initial;--tw-slashed-zero:initial;--tw-numeric-figure:initial;--tw-numeric-spacing:initial;--tw-numeric-fraction:initial;--tw-shadow:0 0 #0000;--tw-shadow-color:initial;--tw-shadow-alpha:100%;--tw-inset-shadow:0 0 #0000;--tw-inset-shadow-color:initial;--tw-inset-shadow-alpha:100%;--tw-ring-color:initial;--tw-ring-shadow:0 0 #0000;--tw-inset-ring-color:initial;--tw-inset-ring-shadow:0 0 #0000;--tw-ring-inset:initial;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-offset-shadow:0 0 #0000;--tw-blur:initial;--tw-brightness:initial;--tw-contrast:initial;--tw-grayscale:initial;--tw-hue-rotate:initial;--tw-invert:initial;--tw-opacity:initial;--tw-saturate:initial;--tw-sepia:initial;--tw-drop-shadow:initial;--tw-drop-shadow-color:initial;--tw-drop-shadow-alpha:100%;--tw-drop-shadow-size:initial;--tw-backdrop-blur:initial;--tw-backdrop-brightness:initial;--tw-backdrop-contrast:initial;--tw-backdrop-grayscale:initial;--tw-backdrop-hue-rotate:initial;--tw-backdrop-invert:initial;--tw-backdrop-opacity:initial;--tw-backdrop-saturate:initial;--tw-backdrop-sepia:initial}::backdrop{--tw-translate-x:0;--tw-translate-y:0;--tw-translate-z:0;--tw-scale-x:1;--tw-scale-y:1;--tw-scale-z:1;--tw-rotate-x:initial;--tw-rotate-y:initial;--tw-rotate-z:initial;--tw-skew-x:initial;--tw-skew-y:initial;--tw-border-style:solid;--tw-leading:initial;--tw-font-weight:initial;--tw-tracking:initial;--tw-ordinal:initial;--tw-slashed-zero:initial;--tw-numeric-figure:initial;--tw-numeric-spacing:initial;--tw-numeric-fraction:initial;--tw-shadow:0 0 #0000;--tw-shadow-color:initial;--tw-shadow-alpha:100%;--tw-inset-shadow:0 0 #0000;--tw-inset-shadow-color:initial;--tw-inset-shadow-alpha:100%;--tw-ring-color:initial;--tw-ring-shadow:0 0 #0000;--tw-inset-ring-color:initial;--tw-inset-ring-shadow:0 0 #0000;--tw-ring-inset:initial;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-offset-shadow:0 0 #0000;--tw-blur:initial;--tw-brightness:initial;--tw-contrast:initial;--tw-grayscale:initial;--tw-hue-rotate:initial;--tw-invert:initial;--tw-opacity:initial;--tw-saturate:initial;--tw-sepia:initial;--tw-drop-shadow:initial;--tw-drop-shadow-color:initial;--tw-drop-shadow-alpha:100%;--tw-drop-shadow-size:initial;--tw-backdrop-blur:initial;--tw-backdrop-brightness:initial;--tw-backdrop-contrast:initial;--tw-backdrop-grayscale:initial;--tw-backdrop-hue-rotate:initial;--tw-backdrop-invert:initial;--tw-backdrop-opacity:initial;--tw-backdrop-saturate:initial;--tw-backdrop-sepia:initial}}}@layer theme{:root,:host{--font-sans:-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans\", Arial, sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Segoe UI Symbol\", \"Noto Color Emoji\";--font-mono:ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace;--color-slate-200:#e2e8f0;--color-slate-300:#cad5e2;--color-slate-400:#90a1b9;--color-slate-500:#62748e;--color-slate-600:#45556c;--color-black:#000;--color-white:#fff;--spacing:.25rem;--text-xs:.75rem;--text-xs--line-height:calc(1 / .75);--text-base:1rem;--text-base--line-height:calc(1.5 / 1);--text-lg:1.125rem;--text-lg--line-height:calc(1.75 / 1.125);--text-xl:1.25rem;--text-xl--line-height:calc(1.75 / 1.25);--font-weight-medium:500;--font-weight-semibold:600;--font-weight-bold:700;--tracking-wide:.025em;--leading-tight:1.25;--leading-snug:1.375;--leading-relaxed:1.625;--radius-md:.375rem;--radius-lg:.5rem;--radius-xl:.75rem;--radius-2xl:1rem;--blur-xl:24px;--default-transition-duration:.15s;--default-transition-timing-function:cubic-bezier(.4, 0, .2, 1);--default-font-family:var(--font-sans);--default-mono-font-family:var(--font-mono)}@supports (color:color(display-p3 0 0 0)){:root,:host{--color-slate-200:color(display-p3 .890322 .909405 .939294);--color-slate-300:color(display-p3 .800294 .834432 .882803);--color-slate-400:color(display-p3 .577446 .629622 .716602);--color-slate-500:color(display-p3 .397645 .452653 .547642);--color-slate-600:color(display-p3 .283418 .332214 .416355)}}@supports (color:lab(0% 0 0)){:root,:host{--color-slate-200:lab(91.7353% -.998765 -4.76968);--color-slate-300:lab(84.7652% -1.94535 -7.93337);--color-slate-400:lab(65.5349% -2.25151 -14.5072);--color-slate-500:lab(48.0876% -2.03595 -16.5814);--color-slate-600:lab(35.5623% -1.74978 -15.4316)}}}@layer base{*,:after,:before{box-sizing:border-box;border:0 solid;margin:0;padding:0}::backdrop{box-sizing:border-box;border:0 solid;margin:0;padding:0}::-webkit-file-upload-button{box-sizing:border-box;border:0 solid;margin:0;padding:0}::file-selector-button{box-sizing:border-box;border:0 solid;margin:0;padding:0}html,:host{-webkit-text-size-adjust:100%;-moz-tab-size:4;tab-size:4;line-height:1.5;font-family:var(--default-font-family,-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", \"Noto Sans\", Arial, sans-serif, \"Apple Color Emoji\", \"Segoe UI Emoji\", \"Segoe UI Symbol\", \"Noto Color Emoji\");font-feature-settings:var(--default-font-feature-settings,normal);font-variation-settings:var(--default-font-variation-settings,normal);-webkit-tap-highlight-color:transparent}hr{height:0;color:inherit;border-top-width:1px}abbr:where([title]){-webkit-text-decoration:underline dotted;text-decoration:underline dotted}h1,h2,h3,h4,h5,h6{font-size:inherit;font-weight:inherit}a{color:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;-webkit-text-decoration:inherit;text-decoration:inherit}b,strong{font-weight:bolder}code,kbd,samp,pre{font-family:var(--default-mono-font-family,ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace);font-feature-settings:var(--default-mono-font-feature-settings,normal);font-variation-settings:var(--default-mono-font-variation-settings,normal);font-size:1em}small{font-size:80%}sub,sup{vertical-align:baseline;font-size:75%;line-height:0;position:relative}sub{bottom:-.25em}sup{top:-.5em}table{text-indent:0;border-color:inherit;border-collapse:collapse}:-moz-focusring:where(:not(iframe)){outline:auto}progress{vertical-align:baseline}summary{display:list-item}ol,ul,menu{list-style:none}img,svg,video,canvas,audio,iframe,embed,object{vertical-align:middle;display:block}img,video{max-width:100%;height:auto}button,input,select,optgroup,textarea{font:inherit;font-feature-settings:inherit;font-variation-settings:inherit;letter-spacing:inherit;color:inherit;opacity:1;background-color:#0000;border-radius:0}::-webkit-file-upload-button{font:inherit;font-feature-settings:inherit;font-variation-settings:inherit;letter-spacing:inherit;color:inherit;opacity:1;background-color:#0000;border-radius:0}::file-selector-button{font:inherit;font-feature-settings:inherit;font-variation-settings:inherit;letter-spacing:inherit;color:inherit;opacity:1;background-color:#0000;border-radius:0}:where(select:-webkit-any([multiple],[size])) optgroup{font-weight:bolder}:where(select:is([multiple],[size])) optgroup{font-weight:bolder}:where(select:-webkit-any([multiple],[size])) optgroup option{padding-inline-start:20px}:where(select:is([multiple],[size])) optgroup option{padding-inline-start:20px}::-webkit-file-upload-button{margin-inline-end:4px}::file-selector-button{margin-inline-end:4px}::placeholder{opacity:1}@supports (not ((-webkit-appearance:-apple-pay-button))) or (contain-intrinsic-size:1px){::placeholder{color:currentColor}@supports (color:color-mix(in lab, red, red)){::placeholder{color:color-mix(in oklab, currentcolor 50%, transparent)}}}textarea{resize:vertical}::-webkit-search-decoration{-webkit-appearance:none}::-webkit-date-and-time-value{min-height:1lh;text-align:inherit}::-webkit-datetime-edit{display:inline-flex}::-webkit-datetime-edit-fields-wrapper{padding:0}::-webkit-datetime-edit{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-year-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-month-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-day-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-hour-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-minute-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-second-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-millisecond-field{padding-block-start:0;padding-block-end:0}::-webkit-datetime-edit-meridiem-field{padding-block-start:0;padding-block-end:0}::-webkit-calendar-picker-indicator{line-height:1}:-moz-ui-invalid{box-shadow:none}button{-webkit-appearance:button;appearance:button}input:where([type=button],[type=reset],[type=submit]){-webkit-appearance:button;appearance:button}::-webkit-file-upload-button{-webkit-appearance:button;appearance:button}::file-selector-button{-webkit-appearance:button;appearance:button}::-webkit-inner-spin-button{height:auto}::-webkit-outer-spin-button{height:auto}[hidden]:where(:not([hidden=until-found])){display:none!important}}@layer components;@layer utilities{.pointer-events-auto{pointer-events:auto}.pointer-events-none{pointer-events:none}.absolute{position:absolute}.fixed{position:fixed}.relative{position:relative}.sticky{position:sticky}.inset-0{top:0;bottom:0;left:0;right:0}.-top-\\[5px\\]{top:-5px}.-top-\\[7px\\]{top:-7px}.top-0{top:0}.top-\\[3px\\]{top:3px}.-right-\\[5px\\]{right:-5px}.-right-\\[7px\\]{right:-7px}.right-0{right:0}.bottom-0{bottom:0}.bottom-\\[60px\\]{bottom:60px}.left-0{left:0}.left-\\[3px\\]{left:3px}.z-\\[1\\]{z-index:1}.z-\\[5\\]{z-index:5}.z-\\[6\\]{z-index:6}.z-\\[7\\]{z-index:7}.z-\\[8\\]{z-index:8}.z-\\[9\\]{z-index:9}.z-\\[10\\]{z-index:10}.-mx-3\\.5{margin-inline:calc(var(--spacing) * -3.5)}.my-1{margin-block:var(--spacing)}.-mt-3\\.5{margin-top:calc(var(--spacing) * -3.5)}.mt-0\\.5{margin-top:calc(var(--spacing) * .5)}.mt-1{margin-top:var(--spacing)}.mt-1\\.5{margin-top:calc(var(--spacing) * 1.5)}.mt-2{margin-top:calc(var(--spacing) * 2)}.mt-2\\.5{margin-top:calc(var(--spacing) * 2.5)}.mb-1{margin-bottom:var(--spacing)}.mb-1\\.5{margin-bottom:calc(var(--spacing) * 1.5)}.mb-2{margin-bottom:calc(var(--spacing) * 2)}.mb-2\\.5{margin-bottom:calc(var(--spacing) * 2.5)}.flex{display:flex}.grid{display:grid}.hidden{display:none}.inline{display:inline}.h-2{height:calc(var(--spacing) * 2)}.h-7{height:calc(var(--spacing) * 7)}.h-8{height:calc(var(--spacing) * 8)}.h-\\[16px\\]{height:16px}.h-\\[17px\\]{height:17px}.h-\\[18px\\]{height:18px}.h-\\[21px\\]{height:21px}.h-\\[24px\\]{height:24px}.h-\\[27px\\]{height:27px}.h-\\[30px\\]{height:30px}.h-\\[32px\\]{height:32px}.h-\\[36px\\]{height:36px}.h-\\[38px\\]{height:38px}.h-\\[40px\\]{height:40px}.h-\\[42px\\]{height:42px}.h-\\[44px\\]{height:44px}.h-\\[46px\\]{height:46px}.h-\\[52px\\]{height:52px}.h-full{height:100%}.h-px{height:1px}.max-h-\\[78\\%\\]{max-height:78%}.min-h-0{min-height:0}.w-2{width:calc(var(--spacing) * 2)}.w-7{width:calc(var(--spacing) * 7)}.w-8{width:calc(var(--spacing) * 8)}.w-48{width:calc(var(--spacing) * 48)}.w-\\[16px\\]{width:16px}.w-\\[17px\\]{width:17px}.w-\\[18px\\]{width:18px}.w-\\[21px\\]{width:21px}.w-\\[24px\\]{width:24px}.w-\\[30px\\]{width:30px}.w-\\[32px\\]{width:32px}.w-\\[40px\\]{width:40px}.w-\\[46px\\]{width:46px}.w-\\[52px\\]{width:52px}.w-full{width:100%}.min-w-0{min-width:0}.flex-1{flex:1}.shrink-0{flex-shrink:0}.-translate-x-1\\/2{--tw-translate-x:calc(calc(1 / 2 * 100%) * -1);translate:var(--tw-translate-x) var(--tw-translate-y)}.translate-x-\\[19px\\]{--tw-translate-x:19px;translate:var(--tw-translate-x) var(--tw-translate-y)}.scale-110{--tw-scale-x:110%;--tw-scale-y:110%;--tw-scale-z:110%;scale:var(--tw-scale-x) var(--tw-scale-y)}.transform{transform:var(--tw-rotate-x, ) var(--tw-rotate-y, ) var(--tw-rotate-z, ) var(--tw-skew-x, ) var(--tw-skew-y, )}.touch-manipulation{touch-action:manipulation}.touch-none{touch-action:none}.resize{resize:both}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.flex-col{flex-direction:column}.items-baseline{align-items:baseline}.items-center{align-items:center}.items-start{align-items:flex-start}.justify-between{justify-content:space-between}.justify-center{justify-content:center}.gap-1{gap:var(--spacing)}.gap-1\\.5{gap:calc(var(--spacing) * 1.5)}.gap-2{gap:calc(var(--spacing) * 2)}.gap-2\\.5{gap:calc(var(--spacing) * 2.5)}.gap-3{gap:calc(var(--spacing) * 3)}.gap-\\[3px\\]{gap:3px}.overflow-auto{overflow:auto}.overflow-hidden{overflow:hidden}.overflow-x-auto{overflow-x:auto}.overflow-y-auto{overflow-y:auto}.overscroll-contain{overscroll-behavior:contain}.rounded-2xl{border-radius:var(--radius-2xl)}.rounded-\\[10px\\]{border-radius:10px}.rounded-full{border-radius:2147483647px}.rounded-lg{border-radius:var(--radius-lg)}.rounded-md{border-radius:var(--radius-md)}.rounded-xl{border-radius:var(--radius-xl)}.rounded-t-2xl{border-top-left-radius:var(--radius-2xl);border-top-right-radius:var(--radius-2xl)}.border{border-style:var(--tw-border-style);border-width:1px}.border-t{border-top-style:var(--tw-border-style);border-top-width:1px}.border-b{border-bottom-style:var(--tw-border-style);border-bottom-width:1px}.border-\\[\\#1c3e71\\]{border-color:#1c3e71}.border-\\[\\#2f7fd8\\]\\/60{border-color:#2f7fd899;border-color:color(display-p3 .274088 .491358 .821601/.6);border-color:lab(51.8481% -.286281 -53.5381/.6)}.border-\\[\\#6b4a1f\\]{border-color:#6b4a1f}.border-\\[\\#6d2f3a\\]{border-color:#6d2f3a}.border-\\[\\#c5d0dd\\]{border-color:#c5d0dd}.border-\\[\\#d5dde6\\]{border-color:#d5dde6}.border-\\[\\#ffab40\\]\\/70{border-color:#ffab40b3;border-color:color(display-p3 .952235 .684995 .337584/.7);border-color:lab(77.1339% 25.4785 64.9914/.7)}.border-transparent{border-color:#0000}.border-white\\/10{border-color:#ffffff1a}@supports (color:color-mix(in lab, red, red)){.border-white\\/10{border-color:color-mix(in oklab, var(--color-white) 10%, transparent)}}.border-white\\/15{border-color:#ffffff26}@supports (color:color-mix(in lab, red, red)){.border-white\\/15{border-color:color-mix(in oklab, var(--color-white) 15%, transparent)}}.border-white\\/20{border-color:#fff3}@supports (color:color-mix(in lab, red, red)){.border-white\\/20{border-color:color-mix(in oklab, var(--color-white) 20%, transparent)}}.border-white\\/25{border-color:#ffffff40}@supports (color:color-mix(in lab, red, red)){.border-white\\/25{border-color:color-mix(in oklab, var(--color-white) 25%, transparent)}}.border-white\\/50{border-color:#ffffff80}@supports (color:color-mix(in lab, red, red)){.border-white\\/50{border-color:color-mix(in oklab, var(--color-white) 50%, transparent)}}.border-white\\/70{border-color:#ffffffb3}@supports (color:color-mix(in lab, red, red)){.border-white\\/70{border-color:color-mix(in oklab, var(--color-white) 70%, transparent)}}.bg-\\[\\#0b1625\\]{background-color:#0b1625}.bg-\\[\\#0d1827\\]{background-color:#0d1827}.bg-\\[\\#0d1827\\]\\/95{background-color:#0d1827f2;background-color:color(display-p3 .0603464 .0929574 .148231/.95);background-color:lab(7.83466% -.758588 -11.9929/.95)}.bg-\\[\\#0d1827\\]\\/97{background-color:#0d1827f7;background-color:color(display-p3 .0603464 .0929574 .148231/.97);background-color:lab(7.83466% -.758588 -11.9929/.97)}.bg-\\[\\#1c3e71\\]{background-color:#1c3e71}.bg-\\[\\#2b3d55\\]{background-color:#2b3d55}.bg-\\[\\#2f7fd8\\]{background-color:#2f7fd8}.bg-\\[\\#2f7fd8\\]\\/20{background-color:#2f7fd833;background-color:color(display-p3 .274088 .491358 .821601/.2);background-color:lab(51.8481% -.286281 -53.5381/.2)}.bg-\\[\\#2f7fd8\\]\\/25{background-color:#2f7fd840;background-color:color(display-p3 .274088 .491358 .821601/.25);background-color:lab(51.8481% -.286281 -53.5381/.25)}.bg-\\[\\#3a1f25\\]{background-color:#3a1f25}.bg-\\[\\#3a2a16\\]{background-color:#3a2a16}.bg-\\[\\#4cd18a\\]{background-color:#4cd18a}.bg-\\[\\#101c2d\\]\\/95{background-color:#101c2df2;background-color:color(display-p3 .0729314 .108535 .171171/.95);background-color:lab(9.85144% -.653051 -13.2502/.95)}.bg-\\[\\#182b42\\]{background-color:#182b42}.bg-\\[\\#08101c\\]\\/95{background-color:#08101cf2;background-color:color(display-p3 .037688 .0618751 .106064/.95);background-color:lab(4.47921% -.265323 -8.76335/.95)}.bg-\\[\\#132235\\]{background-color:#132235}.bg-\\[\\#b3261e\\]\\/35{background-color:#b3261e59;background-color:color(display-p3 .64545 .201908 .155635/.35);background-color:lab(40.4067% 55.7146 41.966/.35)}.bg-\\[\\#ffab40\\]{background-color:#ffab40}.bg-\\[\\#ffb74d\\]{background-color:#ffb74d}.bg-black\\/25{background-color:#00000040}@supports (color:color-mix(in lab, red, red)){.bg-black\\/25{background-color:color-mix(in oklab, var(--color-black) 25%, transparent)}}.bg-black\\/40{background-color:#0006}@supports (color:color-mix(in lab, red, red)){.bg-black\\/40{background-color:color-mix(in oklab, var(--color-black) 40%, transparent)}}.bg-black\\/45{background-color:#00000073}@supports (color:color-mix(in lab, red, red)){.bg-black\\/45{background-color:color-mix(in oklab, var(--color-black) 45%, transparent)}}.bg-white{background-color:var(--color-white)}.bg-white\\/5{background-color:#ffffff0d}@supports (color:color-mix(in lab, red, red)){.bg-white\\/5{background-color:color-mix(in oklab, var(--color-white) 5%, transparent)}}.bg-white\\/10{background-color:#ffffff1a}@supports (color:color-mix(in lab, red, red)){.bg-white\\/10{background-color:color-mix(in oklab, var(--color-white) 10%, transparent)}}.bg-white\\/95{background-color:#fffffff2}@supports (color:color-mix(in lab, red, red)){.bg-white\\/95{background-color:color-mix(in oklab, var(--color-white) 95%, transparent)}}.p-1\\.5{padding:calc(var(--spacing) * 1.5)}.p-2{padding:calc(var(--spacing) * 2)}.p-3\\.5{padding:calc(var(--spacing) * 3.5)}.p-\\[3px\\]{padding:3px}.px-1{padding-inline:var(--spacing)}.px-1\\.5{padding-inline:calc(var(--spacing) * 1.5)}.px-2{padding-inline:calc(var(--spacing) * 2)}.px-2\\.5{padding-inline:calc(var(--spacing) * 2.5)}.px-3{padding-inline:calc(var(--spacing) * 3)}.px-3\\.5{padding-inline:calc(var(--spacing) * 3.5)}.px-4{padding-inline:calc(var(--spacing) * 4)}.px-6{padding-inline:calc(var(--spacing) * 6)}.py-0\\.5{padding-block:calc(var(--spacing) * .5)}.py-1{padding-block:var(--spacing)}.py-1\\.5{padding-block:calc(var(--spacing) * 1.5)}.py-2{padding-block:calc(var(--spacing) * 2)}.py-2\\.5{padding-block:calc(var(--spacing) * 2.5)}.py-3{padding-block:calc(var(--spacing) * 3)}.pt-1{padding-top:var(--spacing)}.pt-1\\.5{padding-top:calc(var(--spacing) * 1.5)}.pt-2\\.5{padding-top:calc(var(--spacing) * 2.5)}.pt-3\\.5{padding-top:calc(var(--spacing) * 3.5)}.pb-0\\.5{padding-bottom:calc(var(--spacing) * .5)}.pb-1\\.5{padding-bottom:calc(var(--spacing) * 1.5)}.pb-2{padding-bottom:calc(var(--spacing) * 2)}.pb-2\\.5{padding-bottom:calc(var(--spacing) * 2.5)}.text-center{text-align:center}.text-left{text-align:left}.text-base{font-size:var(--text-base);line-height:var(--tw-leading,var(--text-base--line-height))}.text-lg{font-size:var(--text-lg);line-height:var(--tw-leading,var(--text-lg--line-height))}.text-xl{font-size:var(--text-xl);line-height:var(--tw-leading,var(--text-xl--line-height))}.text-xs{font-size:var(--text-xs);line-height:var(--tw-leading,var(--text-xs--line-height))}.text-\\[8\\.5px\\]{font-size:8.5px}.text-\\[10\\.5px\\]{font-size:10.5px}.text-\\[10px\\]{font-size:10px}.text-\\[11\\.5px\\]{font-size:11.5px}.text-\\[11px\\]{font-size:11px}.text-\\[12\\.5px\\]{font-size:12.5px}.text-\\[12px\\]{font-size:12px}.text-\\[13\\.5px\\]{font-size:13.5px}.text-\\[13px\\]{font-size:13px}.text-\\[15px\\]{font-size:15px}.text-\\[18px\\]{font-size:18px}.text-\\[20px\\]{font-size:20px}.text-\\[22px\\]{font-size:22px}.text-\\[28px\\]{font-size:28px}.leading-\\[10px\\]{--tw-leading:10px;line-height:10px}.leading-\\[17px\\]{--tw-leading:17px;line-height:17px}.leading-none{--tw-leading:1;line-height:1}.leading-relaxed{--tw-leading:var(--leading-relaxed);line-height:var(--leading-relaxed)}.leading-snug{--tw-leading:var(--leading-snug);line-height:var(--leading-snug)}.leading-tight{--tw-leading:var(--leading-tight);line-height:var(--leading-tight)}.font-bold{--tw-font-weight:var(--font-weight-bold);font-weight:var(--font-weight-bold)}.font-medium{--tw-font-weight:var(--font-weight-medium);font-weight:var(--font-weight-medium)}.font-semibold{--tw-font-weight:var(--font-weight-semibold);font-weight:var(--font-weight-semibold)}.tracking-\\[0\\.08em\\]{--tw-tracking:.08em;letter-spacing:.08em}.tracking-\\[0\\.12em\\]{--tw-tracking:.12em;letter-spacing:.12em}.tracking-\\[0\\.14em\\]{--tw-tracking:.14em;letter-spacing:.14em}.tracking-wide{--tw-tracking:var(--tracking-wide);letter-spacing:var(--tracking-wide)}.break-words{overflow-wrap:break-word}.whitespace-nowrap{white-space:nowrap}.text-\\[\\#1c3e71\\]{color:#1c3e71}.text-\\[\\#9fc0e8\\]{color:#9fc0e8}.text-\\[\\#12233a\\]{color:#12233a}.text-\\[\\#bcdcff\\]{color:#bcdcff}.text-\\[\\#dcebff\\]{color:#dcebff}.text-\\[\\#e6eef8\\]{color:#e6eef8}.text-\\[\\#eef4fb\\]{color:#eef4fb}.text-\\[\\#ffab40\\]{color:#ffab40}.text-\\[\\#ffc9cf\\]{color:#ffc9cf}.text-\\[\\#ffd9dc\\]{color:#ffd9dc}.text-\\[\\#ffd699\\]{color:#ffd699}.text-slate-200{color:var(--color-slate-200)}.text-slate-300{color:var(--color-slate-300)}.text-slate-400{color:var(--color-slate-400)}.text-slate-500{color:var(--color-slate-500)}.text-slate-600{color:var(--color-slate-600)}.text-white{color:var(--color-white)}.uppercase{text-transform:uppercase}.tabular-nums{--tw-numeric-spacing:tabular-nums;font-variant-numeric:var(--tw-ordinal, ) var(--tw-slashed-zero, ) var(--tw-numeric-figure, ) var(--tw-numeric-spacing, ) var(--tw-numeric-fraction, )}.accent-\\[\\#ffab40\\]{accent-color:#ffab40}.opacity-95{opacity:.95}.shadow{--tw-shadow:0 1px 3px 0 var(--tw-shadow-color,#0000001a), 0 1px 2px -1px var(--tw-shadow-color,#0000001a);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_-18px_48px_rgba\\(0\\,0\\,0\\,\\.55\\)\\]{--tw-shadow:0 -18px 48px var(--tw-shadow-color,#0000008c);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_0_8px_rgba\\(76\\,209\\,138\\,\\.65\\)\\]{--tw-shadow:0 0 8px var(--tw-shadow-color,#4cd18aa6);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_2px_8px_rgba\\(0\\,0\\,0\\,\\.35\\)\\]{--tw-shadow:0 2px 8px var(--tw-shadow-color,#00000059);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_4px_14px_rgba\\(0\\,0\\,0\\,\\.4\\)\\]{--tw-shadow:0 4px 14px var(--tw-shadow-color,#0006);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_4px_14px_rgba\\(0\\,0\\,0\\,\\.5\\)\\,0_0_0_3px_rgba\\(255\\,171\\,64\\,\\.12\\)\\]{--tw-shadow:0 4px 14px var(--tw-shadow-color,#00000080), 0 0 0 3px var(--tw-shadow-color,#ffab401f);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_6px_18px_rgba\\(0\\,0\\,0\\,\\.4\\)\\]{--tw-shadow:0 6px 18px var(--tw-shadow-color,#0006);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_6px_18px_rgba\\(229\\,57\\,53\\,\\.45\\)\\]{--tw-shadow:0 6px 18px var(--tw-shadow-color,#e5393573);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_6px_20px_rgba\\(0\\,0\\,0\\,\\.45\\)\\]{--tw-shadow:0 6px 20px var(--tw-shadow-color,#00000073);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_8px_24px_rgba\\(0\\,0\\,0\\,\\.45\\)\\]{--tw-shadow:0 8px 24px var(--tw-shadow-color,#00000073);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_18px_48px_rgba\\(0\\,0\\,0\\,\\.55\\)\\]{--tw-shadow:0 18px 48px var(--tw-shadow-color,#0000008c);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.shadow-\\[0_20px_56px_rgba\\(0\\,0\\,0\\,\\.6\\)\\]{--tw-shadow:0 20px 56px var(--tw-shadow-color,#0009);box-shadow:var(--tw-inset-shadow), var(--tw-inset-ring-shadow), var(--tw-ring-offset-shadow), var(--tw-ring-shadow), var(--tw-shadow)}.blur{--tw-blur:blur(8px);filter:var(--tw-blur, ) var(--tw-brightness, ) var(--tw-contrast, ) var(--tw-grayscale, ) var(--tw-hue-rotate, ) var(--tw-invert, ) var(--tw-saturate, ) var(--tw-sepia, ) var(--tw-drop-shadow, )}.filter{filter:var(--tw-blur, ) var(--tw-brightness, ) var(--tw-contrast, ) var(--tw-grayscale, ) var(--tw-hue-rotate, ) var(--tw-invert, ) var(--tw-saturate, ) var(--tw-sepia, ) var(--tw-drop-shadow, )}.backdrop-blur{--tw-backdrop-blur:blur(8px);-webkit-backdrop-filter:var(--tw-backdrop-blur, ) var(--tw-backdrop-brightness, ) var(--tw-backdrop-contrast, ) var(--tw-backdrop-grayscale, ) var(--tw-backdrop-hue-rotate, ) var(--tw-backdrop-invert, ) var(--tw-backdrop-opacity, ) var(--tw-backdrop-saturate, ) var(--tw-backdrop-sepia, );backdrop-filter:var(--tw-backdrop-blur, ) var(--tw-backdrop-brightness, ) var(--tw-backdrop-contrast, ) var(--tw-backdrop-grayscale, ) var(--tw-backdrop-hue-rotate, ) var(--tw-backdrop-invert, ) var(--tw-backdrop-opacity, ) var(--tw-backdrop-saturate, ) var(--tw-backdrop-sepia, )}.backdrop-blur-xl{--tw-backdrop-blur:blur(var(--blur-xl));-webkit-backdrop-filter:var(--tw-backdrop-blur, ) var(--tw-backdrop-brightness, ) var(--tw-backdrop-contrast, ) var(--tw-backdrop-grayscale, ) var(--tw-backdrop-hue-rotate, ) var(--tw-backdrop-invert, ) var(--tw-backdrop-opacity, ) var(--tw-backdrop-saturate, ) var(--tw-backdrop-sepia, );backdrop-filter:var(--tw-backdrop-blur, ) var(--tw-backdrop-brightness, ) var(--tw-backdrop-contrast, ) var(--tw-backdrop-grayscale, ) var(--tw-backdrop-hue-rotate, ) var(--tw-backdrop-invert, ) var(--tw-backdrop-opacity, ) var(--tw-backdrop-saturate, ) var(--tw-backdrop-sepia, )}.transition-colors{transition-property:color,background-color,border-color,outline-color,text-decoration-color,fill,stroke,--tw-gradient-from,--tw-gradient-via,--tw-gradient-to;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.transition-transform{transition-property:transform,translate,scale,rotate;transition-timing-function:var(--tw-ease,var(--default-transition-timing-function));transition-duration:var(--tw-duration,var(--default-transition-duration))}.select-none{-webkit-user-select:none;user-select:none}.active\\:scale-95:active{--tw-scale-x:95%;--tw-scale-y:95%;--tw-scale-z:95%;scale:var(--tw-scale-x) var(--tw-scale-y)}.active\\:scale-\\[0\\.99\\]:active{scale:.99}.active\\:bg-\\[\\#e8eef6\\]:active{background-color:#e8eef6}.active\\:bg-white\\/10:active{background-color:#ffffff1a}@supports (color:color-mix(in lab, red, red)){.active\\:bg-white\\/10:active{background-color:color-mix(in oklab, var(--color-white) 10%, transparent)}}.disabled\\:opacity-40:disabled{opacity:.4}}:host{-webkit-tap-highlight-color:transparent;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,PingFang SC,Microsoft YaHei,Roboto,sans-serif}#anx-app{color:#eef4fb;-webkit-tap-highlight-color:transparent;font-family:inherit}button:focus-visible{outline-offset:2px;outline:2px solid #ffab40}.anx-joy{pointer-events:none;z-index:2;width:40px;height:40px;position:fixed}.anx-base{opacity:0;pointer-events:none;background:radial-gradient(circle at 50% 45%,#2f7fd829,#2f7fd80d 58%,#2f7fd800 72%);border:1px solid #8ebff53d;border-radius:50%;width:96px;height:96px;transition:opacity .16s,transform .2s cubic-bezier(.22,.61,.36,1);position:absolute;transform:translate(-50%,-50%)scale(.72);box-shadow:0 10px 32px #00000038,inset 0 0 28px #408cdc1a}.anx-base.active{opacity:1;transform:translate(-50%,-50%)scale(1)}.anx-base:after{content:\"\";pointer-events:none;background:#b7d7ff;border-radius:50%;width:5px;height:5px;margin:-2.5px 0 0 -2.5px;position:absolute;top:50%;left:50%;box-shadow:0 0 7px #6eafffcc}.anx-tether{pointer-events:none;width:100%;height:100%;position:absolute;top:0;bottom:0;left:0;right:0;overflow:visible}.anx-tether line{stroke:#9bcdffb8;stroke-width:1.4px;stroke-dasharray:4 4;stroke-linecap:round}.anx-ring{border:1px solid #9ccaff24;border-radius:50%;position:absolute;top:13px;bottom:13px;left:13px;right:13px}.anx-puck{color:#eaf3ff;will-change:transform;pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;background:radial-gradient(circle at 34% 24%,#5b95d6,#265079 56%,#10243a 100%);border:1px solid #b4d8ff61;border-radius:50%;justify-content:center;align-items:center;transition:transform .2s cubic-bezier(.22,.61,.36,1),box-shadow .15s,background .15s;display:flex;position:absolute;top:0;bottom:0;left:0;right:0;box-shadow:0 8px 22px #0000007a,0 0 0 3px #2f7fd81a,inset 0 1px #ffffff42}.anx-puck.active{background:radial-gradient(circle at 34% 24%,#6aa8ea,#2b5f91 56%,#122a44 100%);transition:none;box-shadow:0 10px 28px #00000085,0 0 18px #4c9eff4d,inset 0 1px #ffffff4d}.anx-panel::-webkit-scrollbar{width:6px}.anx-panel::-webkit-scrollbar-thumb{background:#ffffff2e;border-radius:3px}@media (prefers-reduced-motion:reduce){*{transition:none!important}}@property --tw-translate-x{syntax:\"*\";inherits:false;initial-value:0}@property --tw-translate-y{syntax:\"*\";inherits:false;initial-value:0}@property --tw-translate-z{syntax:\"*\";inherits:false;initial-value:0}@property --tw-scale-x{syntax:\"*\";inherits:false;initial-value:1}@property --tw-scale-y{syntax:\"*\";inherits:false;initial-value:1}@property --tw-scale-z{syntax:\"*\";inherits:false;initial-value:1}@property --tw-rotate-x{syntax:\"*\";inherits:false}@property --tw-rotate-y{syntax:\"*\";inherits:false}@property --tw-rotate-z{syntax:\"*\";inherits:false}@property --tw-skew-x{syntax:\"*\";inherits:false}@property --tw-skew-y{syntax:\"*\";inherits:false}@property --tw-border-style{syntax:\"*\";inherits:false;initial-value:solid}@property --tw-leading{syntax:\"*\";inherits:false}@property --tw-font-weight{syntax:\"*\";inherits:false}@property --tw-tracking{syntax:\"*\";inherits:false}@property --tw-ordinal{syntax:\"*\";inherits:false}@property --tw-slashed-zero{syntax:\"*\";inherits:false}@property --tw-numeric-figure{syntax:\"*\";inherits:false}@property --tw-numeric-spacing{syntax:\"*\";inherits:false}@property --tw-numeric-fraction{syntax:\"*\";inherits:false}@property --tw-shadow{syntax:\"*\";inherits:false;initial-value:0 0 #0000}@property --tw-shadow-color{syntax:\"*\";inherits:false}@property --tw-shadow-alpha{syntax:\"<percentage>\";inherits:false;initial-value:100%}@property --tw-inset-shadow{syntax:\"*\";inherits:false;initial-value:0 0 #0000}@property --tw-inset-shadow-color{syntax:\"*\";inherits:false}@property --tw-inset-shadow-alpha{syntax:\"<percentage>\";inherits:false;initial-value:100%}@property --tw-ring-color{syntax:\"*\";inherits:false}@property --tw-ring-shadow{syntax:\"*\";inherits:false;initial-value:0 0 #0000}@property --tw-inset-ring-color{syntax:\"*\";inherits:false}@property --tw-inset-ring-shadow{syntax:\"*\";inherits:false;initial-value:0 0 #0000}@property --tw-ring-inset{syntax:\"*\";inherits:false}@property --tw-ring-offset-width{syntax:\"<length>\";inherits:false;initial-value:0}@property --tw-ring-offset-color{syntax:\"*\";inherits:false;initial-value:#fff}@property --tw-ring-offset-shadow{syntax:\"*\";inherits:false;initial-value:0 0 #0000}@property --tw-blur{syntax:\"*\";inherits:false}@property --tw-brightness{syntax:\"*\";inherits:false}@property --tw-contrast{syntax:\"*\";inherits:false}@property --tw-grayscale{syntax:\"*\";inherits:false}@property --tw-hue-rotate{syntax:\"*\";inherits:false}@property --tw-invert{syntax:\"*\";inherits:false}@property --tw-opacity{syntax:\"*\";inherits:false}@property --tw-saturate{syntax:\"*\";inherits:false}@property --tw-sepia{syntax:\"*\";inherits:false}@property --tw-drop-shadow{syntax:\"*\";inherits:false}@property --tw-drop-shadow-color{syntax:\"*\";inherits:false}@property --tw-drop-shadow-alpha{syntax:\"<percentage>\";inherits:false;initial-value:100%}@property --tw-drop-shadow-size{syntax:\"*\";inherits:false}@property --tw-backdrop-blur{syntax:\"*\";inherits:false}@property --tw-backdrop-brightness{syntax:\"*\";inherits:false}@property --tw-backdrop-contrast{syntax:\"*\";inherits:false}@property --tw-backdrop-grayscale{syntax:\"*\";inherits:false}@property --tw-backdrop-hue-rotate{syntax:\"*\";inherits:false}@property --tw-backdrop-invert{syntax:\"*\";inherits:false}@property --tw-backdrop-opacity{syntax:\"*\";inherits:false}@property --tw-backdrop-saturate{syntax:\"*\";inherits:false}@property --tw-backdrop-sepia{syntax:\"*\";inherits:false}";
	var HANDLES = new Set([
		"panel-header",
		"panel-top",
		"panel-left",
		"panel-right",
		"panel-bottom",
		"panel-top-left",
		"panel-top-right",
		"panel-bottom-left",
		"panel-bottom-right"
	]);
	function parseMatrix(value) {
		if (!value) return {
			a: 1,
			b: 0,
			c: 0,
			d: 1,
			e: 0,
			f: 0
		};
		const matrix = /matrix\(\s*([^)]+)\)/.exec(value);
		if (matrix) {
			const v = matrix[1].split(",").map((n) => Number(n.trim()));
			if (v.length >= 6 && v.every((n) => Number.isFinite(n))) return {
				a: v[0],
				b: v[1],
				c: v[2],
				d: v[3],
				e: v[4],
				f: v[5]
			};
		}
		return {
			a: 1,
			b: 0,
			c: 0,
			d: 1,
			e: 0,
			f: 0
		};
	}
	function groupOf(root, svgSelector) {
		const svg = root.querySelector(svgSelector);
		if (!svg) return null;
		return svg.querySelector("g[transform]") ?? svg.querySelector("g");
	}
	function setMatrix(node, m) {
		node.setAttribute("transform", `matrix(${m.a},${m.b},${m.c},${m.d},${m.e},${m.f})`);
	}
	function ctrlOf(target) {
		if (!(target instanceof Element)) return null;
		const panel = target.closest("adns-illustration-deux-dimension");
		if (!panel) return null;
		try {
			return pageAngular()?.element(panel).isolateScope?.()?.holderCtrl ?? null;
		} catch {
			return null;
		}
	}
	function viewport() {
		const vv = window.visualViewport;
		return {
			left: vv?.offsetLeft ?? 0,
			top: vv?.offsetTop ?? 0,
			width: vv?.width ?? window.innerWidth,
			height: vv?.height ?? window.innerHeight
		};
	}
	function isImageVisible() {
		const rect = document.querySelector("#main-illus")?.getBoundingClientRect();
		if (!rect || rect.width <= 60 || rect.height <= 60) return false;
		const vv = viewport();
		if (!(rect.right > vv.left + 20 && rect.left < vv.left + vv.width - 20 && rect.bottom > vv.top + 20 && rect.top < vv.top + vv.height - 20)) return false;
		if (document.documentElement?.classList.contains("anx-page-maximize")) return document.documentElement.classList.contains("anx-image-open");
		return true;
	}
	function drawerOpen() {
		const html = document.documentElement;
		if (!html) return false;
		return html.classList.contains("anx-context-open") || html.classList.contains("anx-tree-open");
	}
	function panelIsOpen(panel) {
		if (Number(getComputedStyle(panel).opacity || "1") < .5) return false;
		const rect = panel.getBoundingClientRect();
		return rect.width > 20 && rect.height > 20 && panel.offsetLeft > -1e3;
	}
	function placePanel(panel) {
		const vv = viewport();
		const parentRect = panel.offsetParent?.getBoundingClientRect();
		const barBottom = document.querySelector("adns-illustration-panel #toolbar")?.getBoundingClientRect().bottom ?? vv.top + 51 + 88;
		const left = vv.left + Math.max(8, (vv.width - panel.offsetWidth) / 2);
		const top = Math.max(vv.top + 56, barBottom + 8);
		panel.style.left = `${Math.round(left - (parentRect?.left ?? 0))}px`;
		panel.style.top = `${Math.round(top - (parentRect?.top ?? 0))}px`;
		panel.style.opacity = "1";
	}
	function fixIfOpen(panel) {
		if (!document.documentElement?.classList.contains("anx-mobile")) return;
		if (!panelIsOpen(panel)) return;
		if (!isImageVisible() || drawerOpen()) {
			closePanel(panel);
			return;
		}
		const rect = panel.getBoundingClientRect();
		if (rect.left < 4 || rect.right > window.innerWidth - 4 || rect.top < 56) placePanel(panel);
	}
	function closePanel(panel) {
		if (!panelIsOpen(panel)) return;
		const close = panel.querySelector(".panel-close");
		if (close) {
			close.click();
			return;
		}
		ctrlOf(panel)?.togglePanel?.();
	}
	function closeOverviewPanels() {
		document.querySelectorAll("adns-illustration-deux-dimension #panel").forEach(closePanel);
	}
	function domIndicFor(target) {
		const indic = target.closest("#zoom-indic");
		if (!indic) return null;
		const panel = indic.closest("adns-illustration-deux-dimension");
		if (!panel) return null;
		const main = groupOf(panel, "#main-svg");
		if (!main) return null;
		const panelSvg = groupOf(panel, "#panel-svg");
		const mainScale = Math.abs(parseMatrix(main.getAttribute("transform")).a) || 1;
		return {
			indic,
			main,
			panelSvg,
			startX: 0,
			startY: 0,
			origLeft: 0,
			origTop: 0,
			mainScale,
			panelScale: panelSvg ? Math.abs(parseMatrix(panelSvg.getAttribute("transform")).a) || 1 : mainScale
		};
	}
	function domHandleFor(target, id) {
		const panel = target.closest("#panel");
		if (!panel) return null;
		return {
			panel,
			id,
			startX: 0,
			startY: 0,
			origLeft: 0,
			origTop: 0
		};
	}
	function installIllustrationPanel() {
		let mode = null;
		let lastOpen = false;
		const observed = new WeakSet();
		const observer = new MutationObserver((records) => {
			for (const record of records) if (record.target instanceof HTMLElement) fixIfOpen(record.target);
		});
		const observePanel = (panel) => {
			if (observed.has(panel)) return;
			observed.add(panel);
			observer.observe(panel, {
				attributes: true,
				attributeFilter: ["style"]
			});
		};
		const syncOpen = () => {
			let open = false;
			document.querySelectorAll("adns-illustration-deux-dimension #panel").forEach((panel) => {
				if (panelIsOpen(panel) && isImageVisible() && !drawerOpen()) open = true;
			});
			document.documentElement?.classList.toggle("anx-overview-open", open);
			if (open !== lastOpen) {
				lastOpen = open;
				window.dispatchEvent(new CustomEvent("anx-overview-change", { detail: open }));
			}
		};
		const scan = () => {
			document.querySelectorAll("adns-illustration-deux-dimension #panel").forEach(observePanel);
			syncOpen();
		};
		const start = (event) => {
			if (event.pointerType === "mouse" && event.button !== 0) return;
			const target = event.target;
			if (!(target instanceof Element)) return;
			if (target.closest("button, a, md-button, .panel-close")) return;
			const indic = target.closest("#zoom-indic");
			const handle = target.closest("#panel-header, #panel-top, #panel-left, #panel-right, #panel-bottom, #panel-top-left, #panel-top-right, #panel-bottom-left, #panel-bottom-right");
			if (!indic && !handle) return;
			const ctrl = ctrlOf(target);
			if (mode) return;
			if (indic) {
				const dom = domIndicFor(target);
				if (!dom) return;
				dom.startX = event.clientX;
				dom.startY = event.clientY;
				dom.origLeft = Number.parseFloat(dom.indic.style.left) || dom.indic.offsetLeft;
				dom.origTop = Number.parseFloat(dom.indic.style.top) || dom.indic.offsetTop;
				if (ctrl) {
					ctrl.mouseDownIndic?.({
						clientX: event.clientX,
						clientY: event.clientY
					});
					mode = {
						kind: "indic",
						ctrl,
						pointerId: event.pointerId
					};
				} else mode = {
					kind: "dom-indic",
					dom,
					pointerId: event.pointerId
				};
			} else if (handle) {
				const id = handle.id;
				if (!HANDLES.has(id)) return;
				const dom = domHandleFor(target, id);
				if (!dom) return;
				dom.startX = event.clientX;
				dom.startY = event.clientY;
				dom.origLeft = Number.parseFloat(dom.panel.style.left) || dom.panel.offsetLeft;
				dom.origTop = Number.parseFloat(dom.panel.style.top) || dom.panel.offsetTop;
				if (ctrl) {
					ctrl.mouseDownPanel?.({
						currentTarget: { id },
						clientX: event.clientX,
						clientY: event.clientY,
						preventDefault: () => void 0
					});
					mode = {
						kind: "handle",
						ctrl,
						id,
						pointerId: event.pointerId
					};
				} else mode = {
					kind: "dom-handle",
					dom,
					pointerId: event.pointerId
				};
			}
			if (mode) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
		};
		const move = (event) => {
			if (!mode || event.pointerId !== mode.pointerId) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			if (mode.kind === "indic") {
				mode.ctrl.mouseMoveIndic?.({
					clientX: event.clientX,
					clientY: event.clientY
				});
				return;
			}
			if (mode.kind === "handle") {
				mode.ctrl.actualXY = {
					x: event.clientX,
					y: event.clientY
				};
				mode.ctrl.resizePanel?.();
				return;
			}
			if (mode.kind === "dom-indic") {
				const { dom } = mode;
				const dx = event.clientX - dom.startX;
				const dy = event.clientY - dom.startY;
				dom.indic.style.left = `${dom.origLeft + dx}px`;
				dom.indic.style.top = `${dom.origTop + dy}px`;
				const factor = dom.mainScale / dom.panelScale;
				const m = parseMatrix(dom.main.getAttribute("transform"));
				m.e -= dx * factor;
				m.f -= dy * factor;
				setMatrix(dom.main, m);
				return;
			}
			const { dom } = mode;
			if (dom.id === "panel-header") {
				dom.panel.style.left = `${dom.origLeft + (event.clientX - dom.startX)}px`;
				dom.panel.style.top = `${dom.origTop + (event.clientY - dom.startY)}px`;
			}
		};
		const end = (event) => {
			if (!mode) return;
			if (event && event.pointerId !== mode.pointerId) return;
			if (event) {
				event.preventDefault();
				event.stopImmediatePropagation();
			}
			if (mode.kind === "indic") mode.ctrl.mouseUpIndic?.();
			else if (mode.kind === "handle") {
				mode.ctrl.clickedPanelElement = null;
				mode.ctrl.mouseUpIndic?.();
			} else if (mode.kind === "dom-indic") mode.dom.main.dispatchEvent(new Event("touchend", { bubbles: true }));
			mode = null;
			scan();
			document.querySelectorAll("adns-illustration-deux-dimension #panel").forEach(fixIfOpen);
			syncOpen();
		};
		window.addEventListener("pointerdown", start, true);
		window.addEventListener("pointermove", move, {
			capture: true,
			passive: false
		});
		window.addEventListener("pointerup", end, true);
		window.addEventListener("pointercancel", end, true);
		const timer = window.setInterval(() => {
			scan();
			document.querySelectorAll("adns-illustration-deux-dimension #panel").forEach(fixIfOpen);
			syncOpen();
		}, 600);
		const htmlObserver = new MutationObserver(() => {
			if (drawerOpen() || !isImageVisible()) closeOverviewPanels();
			syncOpen();
		});
		if (document.documentElement) htmlObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class"]
		});
		else document.addEventListener("DOMContentLoaded", () => {
			if (document.documentElement) htmlObserver.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ["class"]
			});
		}, { once: true });
		scan();
		return () => {
			window.removeEventListener("pointerdown", start, true);
			window.removeEventListener("pointermove", move, true);
			window.removeEventListener("pointerup", end, true);
			window.removeEventListener("pointercancel", end, true);
			window.clearInterval(timer);
			htmlObserver.disconnect();
			observer.disconnect();
			mode = null;
			document.documentElement?.classList.remove("anx-overview-open");
		};
	}
	var HTTP_URL = (() => {
		try {
			return location.href.replace(/^https:/i, "http:");
		} catch {
			return "http://airnavx.hnatechnic.com/";
		}
	})();
	function mount() {
		if (document.getElementById("anx-https-root")) return;
		const root = document.documentElement;
		if (!root) return;
		if (!document.querySelector("meta[name=\"viewport\"]")) {
			const meta = document.createElement("meta");
			meta.name = "viewport";
			meta.content = "width=device-width, initial-scale=1, viewport-fit=cover";
			(document.head || root).appendChild(meta);
		}
		const host = document.createElement("div");
		host.id = "anx-https-root";
		host.setAttribute("data-anx-ui", "https");
		host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:auto;background:#0b1625;";
		root.appendChild(host);
		const shadow = host.attachShadow({ mode: "open" });
		shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .wrap {
        box-sizing: border-box;
        min-height: 100vh;
        padding: 24px 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        background: radial-gradient(120% 80% at 50% 0%, #17375c 0%, #0b1625 60%);
        color: #eef4fb;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      }
      .card {
        width: 100%;
        max-width: 380px;
        box-sizing: border-box;
        border: 1px solid rgba(255,255,255,.14);
        border-radius: 18px;
        background: rgba(13,24,39,.92);
        box-shadow: 0 20px 56px rgba(0,0,0,.55);
        padding: 22px 20px 18px;
      }
      .kicker {
        font-size: 11px;
        letter-spacing: .18em;
        text-transform: uppercase;
        color: #ffab40;
      }
      h1 {
        margin: 10px 0 8px;
        font-size: 21px;
        line-height: 1.25;
        font-weight: 700;
      }
      p {
        margin: 0 0 12px;
        font-size: 13.5px;
        line-height: 1.55;
        color: #c9d6e6;
      }
      .open {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 48px;
        margin: 16px 0 12px;
        border-radius: 12px;
        background: #2f7fd8;
        color: #fff;
        font-size: 15px;
        font-weight: 600;
        text-decoration: none;
      }
      .url {
        word-break: break-all;
        border-radius: 10px;
        background: #07111d;
        border: 1px solid rgba(255,255,255,.1);
        padding: 10px 12px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11.5px;
        line-height: 1.45;
        color: #9fc0e8;
        user-select: all;
      }
      .hint {
        margin: 12px 0 0;
        font-size: 12px;
        line-height: 1.5;
        color: #93a6bc;
      }
    </style>
    <div class="wrap">
      <div class="card">
        <div class="kicker">AirNavX</div>
        <h1>请用 HTTP 打开</h1>
        <p>HTTPS 入口返回 403/404（nginx），这个站点只能走 HTTP。点下面按钮打开同一个地址。</p>
        <a class="open" href="#" rel="noreferrer">打开 HTTP 版本 →</a>
        <div class="url"></div>
        <p class="hint">如果点开后又跳回 https，请先在浏览器设置里关闭“始终使用安全连接 / HTTPS-Only”，再试一次。</p>
      </div>
    </div>
  `;
		const link = shadow.querySelector("a.open");
		if (link) link.href = HTTP_URL;
		const url = shadow.querySelector(".url");
		if (url) url.textContent = HTTP_URL;
	}
	function bootHttpsNotice() {
		if (document.documentElement) mount();
		else document.addEventListener("DOMContentLoaded", mount, { once: true });
	}
	function isAccessCodePage() {
		if (/access\s*code/i.test(document.title || "")) return true;
		return !!(document.querySelector("input[name=\"access-code\"]") || document.querySelector("form[action*=\"access-code\"]"));
	}
	if (location.protocol === "https:") bootHttpsNotice();
	else {
		installIllustrationPan();
		installIllustrationPanel();
	}
	function mountApp() {
		if (window.top !== window) return;
		if (document.getElementById("anx-root")) return;
		const host = document.createElement("div");
		host.id = "anx-root";
		host.setAttribute("data-anx-ui", "root");
		host.style.cssText = "position: fixed; left: 0; top: 0; width: 100%; height: 100%; z-index: 2147483647; pointer-events: none;";
		document.documentElement.appendChild(host);
		const shadow = host.attachShadow({ mode: "open" });
		const style = document.createElement("style");
		style.textContent = styles_default;
		shadow.appendChild(style);
		const root = document.createElement("div");
		root.id = "anx-app";
		shadow.appendChild(root);
		render(() => createComponent(App, {}), root);
	}
	function boot() {
		if (window.top !== window) return;
		applyPageKind();
		const settings = loadSettings();
		const mobile = resolveMobileMode(settings);
		installSiteCss();
		installViewportMeta(mobile, settings.pageScale);
		if (mobile) document.documentElement.classList.add("anx-mobile");
		const start = () => {
			if (!isAccessCodePage()) mountApp();
		};
		if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
		else start();
	}
	if (location.protocol !== "https:") {
		if (document.documentElement) boot();
		else document.addEventListener("DOMContentLoaded", boot, { once: true });
	}
})();
