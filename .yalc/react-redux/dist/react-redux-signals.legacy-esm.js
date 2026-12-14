import * as React from "react";
//#region src/utils/react-is.ts
const IS_REACT_19 = /* @__PURE__ */ React.version.startsWith("19");
const REACT_ELEMENT_TYPE = /* @__PURE__ */ Symbol.for(IS_REACT_19 ? "react.transitional.element" : "react.element");
const REACT_PORTAL_TYPE = /* @__PURE__ */ Symbol.for("react.portal");
const REACT_FRAGMENT_TYPE = /* @__PURE__ */ Symbol.for("react.fragment");
const REACT_STRICT_MODE_TYPE = /* @__PURE__ */ Symbol.for("react.strict_mode");
const REACT_PROFILER_TYPE = /* @__PURE__ */ Symbol.for("react.profiler");
const REACT_CONSUMER_TYPE = /* @__PURE__ */ Symbol.for("react.consumer");
const REACT_CONTEXT_TYPE = /* @__PURE__ */ Symbol.for("react.context");
const REACT_FORWARD_REF_TYPE = /* @__PURE__ */ Symbol.for("react.forward_ref");
const REACT_SUSPENSE_TYPE = /* @__PURE__ */ Symbol.for("react.suspense");
const REACT_SUSPENSE_LIST_TYPE = /* @__PURE__ */ Symbol.for("react.suspense_list");
const REACT_MEMO_TYPE = /* @__PURE__ */ Symbol.for("react.memo");
const REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy");
const REACT_OFFSCREEN_TYPE = /* @__PURE__ */ Symbol.for("react.offscreen");
const REACT_CLIENT_REFERENCE = /* @__PURE__ */ Symbol.for("react.client.reference");
const ForwardRef = REACT_FORWARD_REF_TYPE;
const Memo = REACT_MEMO_TYPE;
function isValidElementType(type) {
	return typeof type === "string" || typeof type === "function" || type === REACT_FRAGMENT_TYPE || type === REACT_PROFILER_TYPE || type === REACT_STRICT_MODE_TYPE || type === REACT_SUSPENSE_TYPE || type === REACT_SUSPENSE_LIST_TYPE || type === REACT_OFFSCREEN_TYPE || typeof type === "object" && type !== null && (type.$$typeof === REACT_LAZY_TYPE || type.$$typeof === REACT_MEMO_TYPE || type.$$typeof === REACT_CONTEXT_TYPE || type.$$typeof === REACT_CONSUMER_TYPE || type.$$typeof === REACT_FORWARD_REF_TYPE || type.$$typeof === REACT_CLIENT_REFERENCE || type.getModuleId !== void 0) ? !0 : !1;
}
function typeOf(object) {
	if (typeof object === "object" && object !== null) {
		const { $$typeof } = object;
		switch ($$typeof) {
			case REACT_ELEMENT_TYPE: switch (object = object.type, object) {
				case REACT_FRAGMENT_TYPE:
				case REACT_PROFILER_TYPE:
				case REACT_STRICT_MODE_TYPE:
				case REACT_SUSPENSE_TYPE:
				case REACT_SUSPENSE_LIST_TYPE: return object;
				default: switch (object = object && object.$$typeof, object) {
					case REACT_CONTEXT_TYPE:
					case REACT_FORWARD_REF_TYPE:
					case REACT_LAZY_TYPE:
					case REACT_MEMO_TYPE: return object;
					case REACT_CONSUMER_TYPE: return object;
					default: return $$typeof;
				}
			}
			case REACT_PORTAL_TYPE: return $$typeof;
		}
	}
}
function isContextConsumer(object) {
	return IS_REACT_19 ? typeOf(object) === REACT_CONSUMER_TYPE : typeOf(object) === REACT_CONTEXT_TYPE;
}
function isMemo(object) {
	return typeOf(object) === REACT_MEMO_TYPE;
}
//#endregion
//#region src/utils/warning.ts
/**
* Prints a warning in the console if it exists.
*
* @param {String} message The warning message.
* @returns {void}
*/
function warning(message) {
	if (typeof console !== "undefined" && typeof console.error === "function") console.error(message);
	try {
		throw new Error(message);
	} catch (e) {}
}
//#endregion
//#region src/connect/verifySubselectors.ts
function verify(selector, methodName) {
	if (!selector) throw new Error(`Unexpected value for ${methodName} in connect.`);
	else if (methodName === "mapStateToProps" || methodName === "mapDispatchToProps") {
		if (!Object.prototype.hasOwnProperty.call(selector, "dependsOnOwnProps")) warning(`The selector for ${methodName} of connect did not specify a value for dependsOnOwnProps.`);
	}
}
function verifySubselectors(mapStateToProps, mapDispatchToProps, mergeProps) {
	verify(mapStateToProps, "mapStateToProps");
	verify(mapDispatchToProps, "mapDispatchToProps");
	verify(mergeProps, "mergeProps");
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/objectWithoutPropertiesLoose.js
function _objectWithoutPropertiesLoose(r, e) {
	if (null == r) return {};
	var t = {};
	for (var n in r) if ({}.hasOwnProperty.call(r, n)) {
		if (e.includes(n)) continue;
		t[n] = r[n];
	}
	return t;
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/objectWithoutProperties.js
function _objectWithoutProperties(e, t) {
	if (null == e) return {};
	var o, r, i = _objectWithoutPropertiesLoose(e, t);
	if (Object.getOwnPropertySymbols) {
		var s = Object.getOwnPropertySymbols(e);
		for (r = 0; r < s.length; r++) o = s[r], t.includes(o) || {}.propertyIsEnumerable.call(e, o) && (i[o] = e[o]);
	}
	return i;
}
//#endregion
//#region src/connect/selectorFactory.ts
const _excluded$1 = [
	"initMapStateToProps",
	"initMapDispatchToProps",
	"initMergeProps"
];
function pureFinalPropsSelectorFactory(mapStateToProps, mapDispatchToProps, mergeProps, dispatch, { areStatesEqual, areOwnPropsEqual, areStatePropsEqual }) {
	let hasRunAtLeastOnce = false;
	let state;
	let ownProps;
	let stateProps;
	let dispatchProps;
	let mergedProps;
	function handleFirstCall(firstState, firstOwnProps) {
		state = firstState;
		ownProps = firstOwnProps;
		stateProps = mapStateToProps(state, ownProps);
		dispatchProps = mapDispatchToProps(dispatch, ownProps);
		mergedProps = mergeProps(stateProps, dispatchProps, ownProps);
		hasRunAtLeastOnce = true;
		return mergedProps;
	}
	function handleNewPropsAndNewState() {
		stateProps = mapStateToProps(state, ownProps);
		if (mapDispatchToProps.dependsOnOwnProps) dispatchProps = mapDispatchToProps(dispatch, ownProps);
		mergedProps = mergeProps(stateProps, dispatchProps, ownProps);
		return mergedProps;
	}
	function handleNewProps() {
		if (mapStateToProps.dependsOnOwnProps) stateProps = mapStateToProps(state, ownProps);
		if (mapDispatchToProps.dependsOnOwnProps) dispatchProps = mapDispatchToProps(dispatch, ownProps);
		mergedProps = mergeProps(stateProps, dispatchProps, ownProps);
		return mergedProps;
	}
	function handleNewState() {
		const nextStateProps = mapStateToProps(state, ownProps);
		const statePropsChanged = !areStatePropsEqual(nextStateProps, stateProps);
		stateProps = nextStateProps;
		if (statePropsChanged) mergedProps = mergeProps(stateProps, dispatchProps, ownProps);
		return mergedProps;
	}
	function handleSubsequentCalls(nextState, nextOwnProps) {
		const propsChanged = !areOwnPropsEqual(nextOwnProps, ownProps);
		const stateChanged = !areStatesEqual(nextState, state, nextOwnProps, ownProps);
		state = nextState;
		ownProps = nextOwnProps;
		if (propsChanged && stateChanged) return handleNewPropsAndNewState();
		if (propsChanged) return handleNewProps();
		if (stateChanged) return handleNewState();
		return mergedProps;
	}
	return function pureFinalPropsSelector(nextState, nextOwnProps) {
		return hasRunAtLeastOnce ? handleSubsequentCalls(nextState, nextOwnProps) : handleFirstCall(nextState, nextOwnProps);
	};
}
function finalPropsSelectorFactory(dispatch, _ref) {
	let { initMapStateToProps, initMapDispatchToProps, initMergeProps } = _ref, options = _objectWithoutProperties(_ref, _excluded$1);
	const mapStateToProps = initMapStateToProps(dispatch, options);
	const mapDispatchToProps = initMapDispatchToProps(dispatch, options);
	const mergeProps = initMergeProps(dispatch, options);
	if (process.env.NODE_ENV !== "production") verifySubselectors(mapStateToProps, mapDispatchToProps, mergeProps);
	return pureFinalPropsSelectorFactory(mapStateToProps, mapDispatchToProps, mergeProps, dispatch, options);
}
//#endregion
//#region src/utils/bindActionCreators.ts
function bindActionCreators(actionCreators, dispatch) {
	const boundActionCreators = {};
	for (const key in actionCreators) {
		const actionCreator = actionCreators[key];
		if (typeof actionCreator === "function") boundActionCreators[key] = (...args) => dispatch(actionCreator(...args));
	}
	return boundActionCreators;
}
//#endregion
//#region src/utils/isPlainObject.ts
/**
* @param {any} obj The object to inspect.
* @returns {boolean} True if the argument appears to be a plain object.
*/
function isPlainObject$1(obj) {
	if (typeof obj !== "object" || obj === null) return false;
	const proto = Object.getPrototypeOf(obj);
	if (proto === null) return true;
	let baseProto = proto;
	while (Object.getPrototypeOf(baseProto) !== null) baseProto = Object.getPrototypeOf(baseProto);
	return proto === baseProto;
}
//#endregion
//#region src/utils/verifyPlainObject.ts
function verifyPlainObject(value, displayName, methodName) {
	if (!isPlainObject$1(value)) warning(`${methodName}() in ${displayName} must return a plain object. Instead received ${value}.`);
}
//#endregion
//#region src/connect/wrapMapToProps.ts
function wrapMapToPropsConstant(getConstant) {
	return function initConstantSelector(dispatch) {
		const constant = getConstant(dispatch);
		function constantSelector() {
			return constant;
		}
		constantSelector.dependsOnOwnProps = false;
		return constantSelector;
	};
}
function getDependsOnOwnProps(mapToProps) {
	return mapToProps.dependsOnOwnProps != null ? Boolean(mapToProps.dependsOnOwnProps) : mapToProps.length !== 1;
}
function wrapMapToPropsFunc(mapToProps, methodName) {
	return function initProxySelector(dispatch, { displayName }) {
		const proxy = function mapToPropsProxy(stateOrDispatch, ownProps) {
			return proxy.dependsOnOwnProps ? proxy.mapToProps(stateOrDispatch, ownProps) : proxy.mapToProps(stateOrDispatch, void 0);
		};
		proxy.dependsOnOwnProps = true;
		proxy.mapToProps = function detectFactoryAndVerify(stateOrDispatch, ownProps) {
			proxy.mapToProps = mapToProps;
			proxy.dependsOnOwnProps = getDependsOnOwnProps(mapToProps);
			let props = proxy(stateOrDispatch, ownProps);
			if (typeof props === "function") {
				proxy.mapToProps = props;
				proxy.dependsOnOwnProps = getDependsOnOwnProps(props);
				props = proxy(stateOrDispatch, ownProps);
			}
			if (process.env.NODE_ENV !== "production") verifyPlainObject(props, displayName, methodName);
			return props;
		};
		return proxy;
	};
}
//#endregion
//#region src/connect/invalidArgFactory.ts
function createInvalidArgFactory(arg, name) {
	return (dispatch, options) => {
		throw new Error(`Invalid value of type ${typeof arg} for ${name} argument when connecting component ${options.wrappedComponentName}.`);
	};
}
//#endregion
//#region src/connect/mapDispatchToProps.ts
function mapDispatchToPropsFactory(mapDispatchToProps) {
	return mapDispatchToProps && typeof mapDispatchToProps === "object" ? wrapMapToPropsConstant((dispatch) => bindActionCreators(mapDispatchToProps, dispatch)) : !mapDispatchToProps ? wrapMapToPropsConstant((dispatch) => ({ dispatch })) : typeof mapDispatchToProps === "function" ? wrapMapToPropsFunc(mapDispatchToProps, "mapDispatchToProps") : createInvalidArgFactory(mapDispatchToProps, "mapDispatchToProps");
}
//#endregion
//#region src/connect/mapStateToProps.ts
function mapStateToPropsFactory(mapStateToProps) {
	return !mapStateToProps ? wrapMapToPropsConstant(() => ({})) : typeof mapStateToProps === "function" ? wrapMapToPropsFunc(mapStateToProps, "mapStateToProps") : createInvalidArgFactory(mapStateToProps, "mapStateToProps");
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/typeof.js
function _typeof(o) {
	"@babel/helpers - typeof";
	return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(o) {
		return typeof o;
	} : function(o) {
		return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o;
	}, _typeof(o);
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/toPrimitive.js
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
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/toPropertyKey.js
function toPropertyKey(t) {
	var i = toPrimitive(t, "string");
	return "symbol" == _typeof(i) ? i : i + "";
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/defineProperty.js
function _defineProperty(e, r, t) {
	return (r = toPropertyKey(r)) in e ? Object.defineProperty(e, r, {
		value: t,
		enumerable: !0,
		configurable: !0,
		writable: !0
	}) : e[r] = t, e;
}
//#endregion
//#region \0@oxc-project+runtime@0.148.0/helpers/esm/objectSpread2.js
function ownKeys(e, r) {
	var t = Object.keys(e);
	if (Object.getOwnPropertySymbols) {
		var o = Object.getOwnPropertySymbols(e);
		r && (o = o.filter(function(r) {
			return Object.getOwnPropertyDescriptor(e, r).enumerable;
		})), t.push.apply(t, o);
	}
	return t;
}
function _objectSpread2(e) {
	for (var r = 1; r < arguments.length; r++) {
		var t = null != arguments[r] ? arguments[r] : {};
		r % 2 ? ownKeys(Object(t), !0).forEach(function(r) {
			_defineProperty(e, r, t[r]);
		}) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function(r) {
			Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r));
		});
	}
	return e;
}
//#endregion
//#region src/connect/mergeProps.ts
function defaultMergeProps(stateProps, dispatchProps, ownProps) {
	return _objectSpread2(_objectSpread2(_objectSpread2({}, ownProps), stateProps), dispatchProps);
}
function wrapMergePropsFunc(mergeProps) {
	return function initMergePropsProxy(dispatch, { displayName, areMergedPropsEqual }) {
		let hasRunOnce = false;
		let mergedProps;
		return function mergePropsProxy(stateProps, dispatchProps, ownProps) {
			const nextMergedProps = mergeProps(stateProps, dispatchProps, ownProps);
			if (hasRunOnce) {
				if (!areMergedPropsEqual(nextMergedProps, mergedProps)) mergedProps = nextMergedProps;
			} else {
				hasRunOnce = true;
				mergedProps = nextMergedProps;
				if (process.env.NODE_ENV !== "production") verifyPlainObject(mergedProps, displayName, "mergeProps");
			}
			return mergedProps;
		};
	};
}
function mergePropsFactory(mergeProps) {
	return !mergeProps ? () => defaultMergeProps : typeof mergeProps === "function" ? wrapMergePropsFunc(mergeProps) : createInvalidArgFactory(mergeProps, "mergeProps");
}
//#endregion
//#region src/utils/batch.ts
function defaultNoopBatch(callback) {
	callback();
}
//#endregion
//#region src/utils/Subscription.ts
function createListenerCollection() {
	let first = null;
	let last = null;
	return {
		clear() {
			first = null;
			last = null;
		},
		notify() {
			defaultNoopBatch(() => {
				let listener = first;
				while (listener) {
					listener.callback();
					listener = listener.next;
				}
			});
		},
		get() {
			const listeners = [];
			let listener = first;
			while (listener) {
				listeners.push(listener);
				listener = listener.next;
			}
			return listeners;
		},
		subscribe(callback) {
			let isSubscribed = true;
			const listener = last = {
				callback,
				next: null,
				prev: last
			};
			if (listener.prev) listener.prev.next = listener;
			else first = listener;
			return function unsubscribe() {
				if (!isSubscribed || first === null) return;
				isSubscribed = false;
				if (listener.next) listener.next.prev = listener.prev;
				else last = listener.prev;
				if (listener.prev) listener.prev.next = listener.next;
				else first = listener.next;
			};
		}
	};
}
const nullListeners = {
	notify() {},
	get: () => []
};
function createSubscription(store, parentSub) {
	let unsubscribe;
	let listeners = nullListeners;
	let subscriptionsAmount = 0;
	let selfSubscribed = false;
	function addNestedSub(listener) {
		trySubscribe();
		const cleanupListener = listeners.subscribe(listener);
		let removed = false;
		return () => {
			if (!removed) {
				removed = true;
				cleanupListener();
				tryUnsubscribe();
			}
		};
	}
	function notifyNestedSubs() {
		listeners.notify();
	}
	function handleChangeWrapper() {
		if (subscription.onStateChange) subscription.onStateChange();
	}
	function isSubscribed() {
		return selfSubscribed;
	}
	function trySubscribe() {
		subscriptionsAmount++;
		if (!unsubscribe) {
			unsubscribe = parentSub ? parentSub.addNestedSub(handleChangeWrapper) : store.subscribe(handleChangeWrapper);
			listeners = createListenerCollection();
		}
	}
	function tryUnsubscribe() {
		subscriptionsAmount--;
		if (unsubscribe && subscriptionsAmount === 0) {
			unsubscribe();
			unsubscribe = void 0;
			listeners.clear();
			listeners = nullListeners;
		}
	}
	function trySubscribeSelf() {
		if (!selfSubscribed) {
			selfSubscribed = true;
			trySubscribe();
		}
	}
	function tryUnsubscribeSelf() {
		if (selfSubscribed) {
			selfSubscribed = false;
			tryUnsubscribe();
		}
	}
	const subscription = {
		addNestedSub,
		notifyNestedSubs,
		handleChangeWrapper,
		isSubscribed,
		trySubscribe: trySubscribeSelf,
		tryUnsubscribe: tryUnsubscribeSelf,
		getListeners: () => listeners
	};
	return subscription;
}
//#endregion
//#region src/utils/useIsomorphicLayoutEffect.ts
const canUseDOM = () => !!(typeof window !== "undefined" && typeof window.document !== "undefined" && typeof window.document.createElement !== "undefined");
const isDOM = /* @__PURE__ */ canUseDOM();
/**
* Checks if the code is running in a React Native environment.
*
* @returns Whether the code is running in a React Native environment.
*
* @see {@link https://github.com/facebook/react-native/issues/1331 Reference}
*/
const isRunningInReactNative = () => typeof navigator !== "undefined" && navigator.product === "ReactNative";
const isReactNative = /* @__PURE__ */ isRunningInReactNative();
const getUseIsomorphicLayoutEffect = () => isDOM || isReactNative ? React.useLayoutEffect : React.useEffect;
const useIsomorphicLayoutEffect = /* @__PURE__ */ getUseIsomorphicLayoutEffect();
//#endregion
//#region src/utils/shallowEqual.ts
function is(x, y) {
	if (x === y) return x !== 0 || y !== 0 || 1 / x === 1 / y;
	else return x !== x && y !== y;
}
function shallowEqual(objA, objB) {
	if (is(objA, objB)) return true;
	if (typeof objA !== "object" || objA === null || typeof objB !== "object" || objB === null) return false;
	const keysA = Object.keys(objA);
	const keysB = Object.keys(objB);
	if (keysA.length !== keysB.length) return false;
	for (let i = 0; i < keysA.length; i++) if (!Object.prototype.hasOwnProperty.call(objB, keysA[i]) || !is(objA[keysA[i]], objB[keysA[i]])) return false;
	return true;
}
//#endregion
//#region src/utils/hoistStatics.ts
const REACT_STATICS = {
	childContextTypes: true,
	contextType: true,
	contextTypes: true,
	defaultProps: true,
	displayName: true,
	getDefaultProps: true,
	getDerivedStateFromError: true,
	getDerivedStateFromProps: true,
	mixins: true,
	propTypes: true,
	type: true
};
const KNOWN_STATICS = {
	name: true,
	length: true,
	prototype: true,
	caller: true,
	callee: true,
	arguments: true,
	arity: true
};
const FORWARD_REF_STATICS = {
	$$typeof: true,
	render: true,
	defaultProps: true,
	displayName: true,
	propTypes: true
};
const MEMO_STATICS = {
	$$typeof: true,
	compare: true,
	defaultProps: true,
	displayName: true,
	propTypes: true,
	type: true
};
const TYPE_STATICS = {
	[ForwardRef]: FORWARD_REF_STATICS,
	[Memo]: MEMO_STATICS
};
function getStatics(component) {
	if (isMemo(component)) return MEMO_STATICS;
	return TYPE_STATICS[component["$$typeof"]] || REACT_STATICS;
}
const defineProperty = Object.defineProperty;
const getOwnPropertyNames = Object.getOwnPropertyNames;
const getOwnPropertySymbols = Object.getOwnPropertySymbols;
const getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
const getPrototypeOf = Object.getPrototypeOf;
const objectPrototype = Object.prototype;
function hoistNonReactStatics(targetComponent, sourceComponent) {
	if (typeof sourceComponent !== "string") {
		if (objectPrototype) {
			const inheritedComponent = getPrototypeOf(sourceComponent);
			if (inheritedComponent && inheritedComponent !== objectPrototype) hoistNonReactStatics(targetComponent, inheritedComponent);
		}
		let keys = getOwnPropertyNames(sourceComponent);
		if (getOwnPropertySymbols) keys = keys.concat(getOwnPropertySymbols(sourceComponent));
		const targetStatics = getStatics(targetComponent);
		const sourceStatics = getStatics(sourceComponent);
		for (let i = 0; i < keys.length; ++i) {
			const key = keys[i];
			if (!KNOWN_STATICS[key] && !(sourceStatics && sourceStatics[key]) && !(targetStatics && targetStatics[key])) {
				const descriptor = getOwnPropertyDescriptor(sourceComponent, key);
				try {
					defineProperty(targetComponent, key, descriptor);
				} catch (e) {}
			}
		}
	}
	return targetComponent;
}
//#endregion
//#region src/components/Context.ts
const ContextKey = /* @__PURE__ */ Symbol.for(`react-redux-context`);
const gT = typeof globalThis !== "undefined" ? globalThis : {};
function getContext() {
	var _gT$ContextKey;
	if (!React.createContext) return {};
	const contextMap = (_gT$ContextKey = gT[ContextKey]) !== null && _gT$ContextKey !== void 0 ? _gT$ContextKey : gT[ContextKey] = /* @__PURE__ */ new Map();
	let realContext = contextMap.get(React.createContext);
	if (!realContext) {
		realContext = React.createContext(null);
		if (process.env.NODE_ENV !== "production") realContext.displayName = "ReactRedux";
		contextMap.set(React.createContext, realContext);
	}
	return realContext;
}
const ReactReduxContext = /*#__PURE__*/ getContext();
//#endregion
//#region src/components/connect.tsx
const _excluded = ["reactReduxForwardedRef"];
const NO_SUBSCRIPTION_ARRAY = [null, null];
const stringifyComponent = (Comp) => {
	try {
		return JSON.stringify(Comp);
	} catch (err) {
		return String(Comp);
	}
};
function useIsomorphicLayoutEffectWithArgs(effectFunc, effectArgs, dependencies) {
	useIsomorphicLayoutEffect(() => effectFunc(...effectArgs), dependencies);
}
function captureWrapperProps(lastWrapperProps, lastChildProps, renderIsScheduled, wrapperProps, childPropsFromStoreUpdate, notifyNestedSubs) {
	lastWrapperProps.current = wrapperProps;
	renderIsScheduled.current = false;
	if (childPropsFromStoreUpdate.current) {
		childPropsFromStoreUpdate.current = null;
		notifyNestedSubs();
	}
}
function subscribeUpdates(shouldHandleStateChanges, store, subscription, childPropsSelector, lastWrapperProps, lastChildProps, renderIsScheduled, isMounted, childPropsFromStoreUpdate, notifyNestedSubs, additionalSubscribeListener, displayName) {
	if (!shouldHandleStateChanges) return () => {};
	let didUnsubscribe = false;
	let lastThrownError = null;
	const checkForUpdates = () => {
		if (didUnsubscribe || !isMounted.current) return;
		const latestStoreState = store.getState();
		let newChildProps, error;
		try {
			newChildProps = childPropsSelector(latestStoreState, lastWrapperProps.current);
		} catch (e) {
			error = e;
			lastThrownError = e;
			if (process.env.NODE_ENV !== "production") console.error(`An error occurred in \`mapStateToProps\` (or a selector) of the \`connect()\`-ed component "${displayName}". See https://github.com/reduxjs/react-redux/issues/1942 for details.`, e);
		}
		if (!error) lastThrownError = null;
		if (newChildProps === lastChildProps.current) {
			if (!renderIsScheduled.current) notifyNestedSubs();
		} else {
			lastChildProps.current = newChildProps;
			childPropsFromStoreUpdate.current = newChildProps;
			renderIsScheduled.current = true;
			additionalSubscribeListener();
		}
	};
	subscription.onStateChange = checkForUpdates;
	subscription.trySubscribe();
	checkForUpdates();
	const unsubscribeWrapper = () => {
		didUnsubscribe = true;
		subscription.tryUnsubscribe();
		subscription.onStateChange = null;
		if (lastThrownError) throw lastThrownError;
	};
	return unsubscribeWrapper;
}
function strictEqual(a, b) {
	return a === b;
}
let hasWarnedAboutDeprecatedPureOption = false;
/**
* @deprecated
*
* **We recommend using the `useSelector` and `useDispatch` hooks instead.**
* See https://react-redux.js.org/api/hooks
*
* If you need to use `connect` without this visual deprecation warning,
* import `legacy_connect` instead:
*
* `import { legacy_connect as connect } from 'react-redux'`
*
* Connects a React component to a Redux store.
*
* - Without arguments, just wraps the component, without changing the behavior / props
*
* - If 2 params are passed (3rd param, mergeProps, is skipped), default behavior
* is to override ownProps (as stated in the docs), so what remains is everything that's
* not a state or dispatch prop
*
* - When 3rd param is passed, we don't know if ownProps propagate and whether they
* should be valid component props, because it depends on mergeProps implementation.
* As such, it is the user's responsibility to extend ownProps interface from state or
* dispatch props or both when applicable
*
* @param mapStateToProps A function that extracts values from state
* @param mapDispatchToProps Setup for dispatching actions
* @param mergeProps Optional callback to merge state and dispatch props together
* @param options Options for configuring the connection
*
*/
function _connect(mapStateToProps, mapDispatchToProps, mergeProps, { pure, areStatesEqual = strictEqual, areOwnPropsEqual = shallowEqual, areStatePropsEqual = shallowEqual, areMergedPropsEqual = shallowEqual, forwardRef = false, context = ReactReduxContext } = {}) {
	if (process.env.NODE_ENV !== "production") {
		if (pure !== void 0 && !hasWarnedAboutDeprecatedPureOption) {
			hasWarnedAboutDeprecatedPureOption = true;
			warning("The `pure` option has been removed. `connect` is now always a \"pure/memoized\" component");
		}
	}
	const Context = context;
	const initMapStateToProps = mapStateToPropsFactory(mapStateToProps);
	const initMapDispatchToProps = mapDispatchToPropsFactory(mapDispatchToProps);
	const initMergeProps = mergePropsFactory(mergeProps);
	const shouldHandleStateChanges = Boolean(mapStateToProps);
	const wrapWithConnect = (WrappedComponent) => {
		if (process.env.NODE_ENV !== "production") {
			if (!/* @__PURE__ */ isValidElementType(WrappedComponent)) throw new Error(`You must pass a component to the function returned by connect. Instead received ${stringifyComponent(WrappedComponent)}`);
		}
		const wrappedComponentName = WrappedComponent.displayName || WrappedComponent.name || "Component";
		const displayName = `Connect(${wrappedComponentName})`;
		const selectorFactoryOptions = {
			shouldHandleStateChanges,
			displayName,
			wrappedComponentName,
			WrappedComponent,
			initMapStateToProps,
			initMapDispatchToProps,
			initMergeProps,
			areStatesEqual,
			areStatePropsEqual,
			areOwnPropsEqual,
			areMergedPropsEqual
		};
		function ConnectFunction(props) {
			const [propsContext, reactReduxForwardedRef, wrapperProps] = React.useMemo(() => {
				const { reactReduxForwardedRef } = props, wrapperProps = _objectWithoutProperties(props, _excluded);
				return [
					props.context,
					reactReduxForwardedRef,
					wrapperProps
				];
			}, [props]);
			const ContextToUse = React.useMemo(() => {
				let ResultContext = Context;
				if (propsContext === null || propsContext === void 0 ? void 0 : propsContext.Consumer) {
					if (process.env.NODE_ENV !== "production") {
						if (!/* @__PURE__ */ isContextConsumer(/* @__PURE__ */ React.createElement(propsContext.Consumer, null))) throw new Error("You must pass a valid React context consumer as `props.context`");
					}
					ResultContext = propsContext;
				}
				return ResultContext;
			}, [propsContext, Context]);
			const contextValue = React.useContext(ContextToUse);
			const didStoreComeFromProps = Boolean(props.store) && Boolean(props.store.getState) && Boolean(props.store.dispatch);
			const didStoreComeFromContext = Boolean(contextValue) && Boolean(contextValue.store);
			if (process.env.NODE_ENV !== "production" && !didStoreComeFromProps && !didStoreComeFromContext) throw new Error(`Could not find "store" in the context of "${displayName}". Either wrap the root component in a <Provider>, or pass a custom React context provider to <Provider> and the corresponding React context consumer to ${displayName} in connect options.`);
			const store = didStoreComeFromProps ? props.store : contextValue.store;
			const getServerState = didStoreComeFromContext ? contextValue.getServerState : store.getState;
			const childPropsSelector = React.useMemo(() => {
				return finalPropsSelectorFactory(store.dispatch, selectorFactoryOptions);
			}, [store]);
			const [subscription, notifyNestedSubs] = React.useMemo(() => {
				if (!shouldHandleStateChanges) return NO_SUBSCRIPTION_ARRAY;
				const subscription = createSubscription(store, didStoreComeFromProps ? void 0 : contextValue.subscription);
				return [subscription, subscription.notifyNestedSubs.bind(subscription)];
			}, [
				store,
				didStoreComeFromProps,
				contextValue
			]);
			const overriddenContextValue = React.useMemo(() => {
				if (didStoreComeFromProps) return contextValue;
				return _objectSpread2(_objectSpread2({}, contextValue), {}, { subscription });
			}, [
				didStoreComeFromProps,
				contextValue,
				subscription
			]);
			const lastChildProps = React.useRef(void 0);
			const lastWrapperProps = React.useRef(wrapperProps);
			const childPropsFromStoreUpdate = React.useRef(void 0);
			const renderIsScheduled = React.useRef(false);
			const isMounted = React.useRef(false);
			/**
			* @todo Change this to `React.useRef<Error>(undefined)` after upgrading to React 19.
			*/
			const latestSubscriptionCallbackError = React.useRef(void 0);
			useIsomorphicLayoutEffect(() => {
				isMounted.current = true;
				return () => {
					isMounted.current = false;
				};
			}, []);
			const actualChildPropsSelector = React.useMemo(() => {
				const selector = () => {
					if (childPropsFromStoreUpdate.current && wrapperProps === lastWrapperProps.current) return childPropsFromStoreUpdate.current;
					return childPropsSelector(store.getState(), wrapperProps);
				};
				return selector;
			}, [store, wrapperProps]);
			const subscribeForReact = React.useMemo(() => {
				const subscribe = (reactListener) => {
					if (!subscription) return () => {};
					return subscribeUpdates(shouldHandleStateChanges, store, subscription, childPropsSelector, lastWrapperProps, lastChildProps, renderIsScheduled, isMounted, childPropsFromStoreUpdate, notifyNestedSubs, reactListener, displayName);
				};
				return subscribe;
			}, [subscription]);
			useIsomorphicLayoutEffectWithArgs(captureWrapperProps, [
				lastWrapperProps,
				lastChildProps,
				renderIsScheduled,
				wrapperProps,
				childPropsFromStoreUpdate,
				notifyNestedSubs
			]);
			let actualChildProps;
			try {
				actualChildProps = React.useSyncExternalStore(subscribeForReact, actualChildPropsSelector, getServerState ? () => childPropsSelector(getServerState(), wrapperProps) : actualChildPropsSelector);
			} catch (err) {
				if (latestSubscriptionCallbackError.current) err.message += `\nThe error may be correlated with this previous error:\n${latestSubscriptionCallbackError.current.stack}\n\n`;
				throw err;
			}
			useIsomorphicLayoutEffect(() => {
				latestSubscriptionCallbackError.current = void 0;
				childPropsFromStoreUpdate.current = void 0;
				lastChildProps.current = actualChildProps;
			});
			const renderedWrappedComponent = React.useMemo(() => {
				const effectiveProps = _objectSpread2({}, actualChildProps);
				if (forwardRef) effectiveProps.ref = reactReduxForwardedRef;
				return /* @__PURE__ */ React.createElement(WrappedComponent, effectiveProps);
			}, [
				reactReduxForwardedRef,
				WrappedComponent,
				actualChildProps
			]);
			return React.useMemo(() => {
				if (shouldHandleStateChanges) return /* @__PURE__ */ React.createElement(ContextToUse.Provider, { value: overriddenContextValue }, renderedWrappedComponent);
				return renderedWrappedComponent;
			}, [
				ContextToUse,
				renderedWrappedComponent,
				overriddenContextValue
			]);
		}
		const Connect = React.memo(ConnectFunction);
		Connect.WrappedComponent = WrappedComponent;
		Connect.displayName = ConnectFunction.displayName = displayName;
		if (forwardRef) {
			const forwarded = React.forwardRef(function forwardConnectRef(props, ref) {
				return /* @__PURE__ */ React.createElement(Connect, _objectSpread2(_objectSpread2({}, props), {}, { reactReduxForwardedRef: ref }));
			});
			forwarded.displayName = displayName;
			forwarded.WrappedComponent = WrappedComponent;
			return /*#__PURE__*/ hoistNonReactStatics(forwarded, WrappedComponent);
		}
		return /*#__PURE__*/ hoistNonReactStatics(Connect, WrappedComponent);
	};
	return wrapWithConnect;
}
/**
*  * @deprecated
*
* **We recommend using the `useSelector` and `useDispatch` hooks instead.**
* See https://react-redux.js.org/api/hooks
*
* If you need to use `connect` without this visual deprecation warning,
* import `legacy_connect` instead:
*
* `import { legacy_connect as connect } from 'react-redux'`
*/
const connect = _connect;
/**
* Connects a React component to a Redux store. Same as `connect` but without
* the deprecation warning.
*
* **We recommend using the `useSelector` and `useDispatch` hooks instead.**
* See https://react-redux.js.org/api/hooks
*/
const legacy_connect = _connect;
//#endregion
//#region src/signals/arrayKeys.ts
/** Candidate key field names, checked in priority order. */
const KEY_CANDIDATES = [
	"id",
	"key",
	"_id",
	"__id"
];
/**
* Detect an identity key field on an object.
* Returns the property name if found, undefined otherwise.
* Checks 'id' > 'key' > '_id' > '__id' — same priority order as Legend State.
* @param obj - The object to inspect for a key field
* @returns The key field name, or undefined if none found
*/
function findKeyField(obj) {
	for (let i = 0; i < KEY_CANDIDATES.length; i++) {
		const candidate = KEY_CANDIDATES[i];
		if (getKeyValue(obj, candidate) !== void 0) return candidate;
	}
}
const NEEDS_ESCAPE = /[%.{}"@]/;
/**
* Encode a single path segment so it can be safely joined with '.' into
* a path string. Reserved characters are %-escaped. The common case
* (no reserved characters) returns the input string unchanged.
* Used for object property keys, identity key values, and column props.
* @param s - The raw segment (object key or stringified key value)
* @returns The encoded segment
*/
function encodePathSegment(s) {
	if (!NEEDS_ESCAPE.test(s)) return s;
	return s.replace(/%/g, "%25").replace(/\./g, "%2E").replace(/\{/g, "%7B").replace(/\}/g, "%7D").replace(/"/g, "%22").replace(/@/g, "%40");
}
/**
* Join an ALREADY-ENCODED segment (or an array index) onto a parent
* path. The root object's path is the empty string, so a root-level
* segment is the path by itself. Callers must run object keys through
* `encodePathSegment` first; array indexes need no encoding.
* @param parentPath - Path of the containing object ('' for the root)
* @param segment - Encoded segment or array index
* @returns The joined path key
*/
function joinPath(parentPath, segment) {
	return parentPath ? parentPath + "." + segment : String(segment);
}
/**
* Path of the `@@keys` meta signal for an object/array. Built raw (NOT
* via encodePathSegment): '@@keys' is a meta segment, and encoding
* would turn it into an ordinary (escaped) property path. A state key
* literally named '@@keys' encodes to '%40%40keys' and cannot collide.
* @param parentPath - Path of the object whose key set is tracked
* @returns The meta path key
*/
function keysMetaPath(parentPath) {
	return joinPath(parentPath, "@@keys");
}
/**
* Render a key value as a path segment fragment.
*
* Two invariants:
* 1. No '.', '{', or '}' in the output (escaped as %XX) so path
*    prefix walking and pruning stay correct for ids like "a@b.com".
* 2. A string key never renders identically to a number key. Strings
*    whose escaped form matches a number's rendering (e.g. "1", "1.5")
*    are wrapped in quotes: number 1 → `1`, string "1" → `"1"`.
* @param keyValue - The identity key value
* @returns The encoded segment fragment
*/
function encodeKeyValue(keyValue) {
	if (typeof keyValue === "number") {
		if (Number.isInteger(keyValue)) return String(keyValue);
		return encodePathSegment(String(keyValue));
	}
	const escaped = encodePathSegment(keyValue);
	return String(Number(keyValue)) === keyValue ? "\"" + escaped + "\"" : escaped;
}
/**
* Build the identity path segment for an array element.
* e.g., arrayPath="items", keyField="id", element={id: 42} → "items.{id:42}"
* Key values are encoded: dots/braces are %-escaped, and numeric-looking
* string keys are quoted to stay distinct from number keys.
* @param arrayPath - Parent array's path
* @param keyField - The identity key field name
* @param keyValue - The identity key value
* @returns The identity-based path string
*/
function buildIdentityPath(arrayPath, keyField, keyValue) {
	return joinPath(arrayPath, `{${keyField}:${encodeKeyValue(keyValue)}}`);
}
/**
* Extract a key value from an array element.
* Returns undefined if element is not an object or the key is missing or
* not a string or number (it must fit in a path string).
* @param element - The array element to extract the key from
* @param keyField - The identity key field name
* @returns The key value, or undefined if not extractable
*/
function getKeyValue(element, keyField) {
	if (element === null || typeof element !== "object" || Array.isArray(element)) return;
	const value = element[keyField];
	if (typeof value === "string" || typeof value === "number") return value;
}
/**
* Path key for an object element of a tracked array: the identity path
* (`items.{id:42}`) when the array has a detectable key field, otherwise
* the index path (`items.3`). Detects and records the array's key field
* on first use.
* @param registry - Signal registry holding per-array metadata
* @param arrayPath - Path of the containing array
* @param index - The element's index (number or canonical index string)
* @param element - The raw element object
* @returns The element's path key
*/
function getElementPathKey(registry, arrayPath, index, element) {
	if (!Array.isArray(element)) {
		const keyField = registry.keyFieldFor(arrayPath, element);
		if (keyField !== void 0) {
			const kv = getKeyValue(element, keyField);
			if (kv !== void 0) return buildIdentityPath(arrayPath, keyField, kv);
		}
	}
	return joinPath(arrayPath, typeof index === "number" ? index : encodePathSegment(index));
}
//#endregion
//#region src/signals/counters.ts
const readCounters = () => {
	const target = globalThis.__REACT_REDUX_SIGNALS_COUNTERS__;
	if (typeof target !== "object" || target === null) return null;
	return Object.assign(target, {
		dispatches: 0,
		hooksMounted: 0,
		hooksUnmounted: 0,
		coarseHits: 0,
		coarseReruns: 0,
		promotions: 0,
		promotionsCapped: 0,
		keptCoarse: 0,
		probeEvals: 0,
		trackedEvals: 0,
		rawEvals: 0,
		rootProxies: 0,
		childProxies: 0,
		signalsCreated: 0,
		signalsReleased: 0
	});
};
let countersRead = false;
let counters = null;
function initCounters() {
	if (countersRead) return;
	countersRead = true;
	counters = readCounters();
}
//#endregion
//#region src/signals/objects.ts
function isObjectOrArray(v) {
	return v !== null && typeof v === "object";
}
/**
* True for objects whose prototype is exactly `Object.prototype` or
* `null`. Stricter than `utils/isPlainObject`, which also accepts plain
* objects from another realm: the signals proxies only wrap objects whose
* properties can be read without internal slots.
*/
function isPlainObject(v) {
	if (!isObjectOrArray(v)) return false;
	const proto = Object.getPrototypeOf(v);
	return proto === Object.prototype || proto === null;
}
//#endregion
//#region src/signals/segmentIndex.ts
const EMPTY = [];
function isLeaf(rec) {
	return rec.whole || rec.children === null;
}
function newNode() {
	return {
		regs: null,
		children: null
	};
}
function add(node, rec, reg) {
	for (const [key, childRec] of rec.children) {
		let children = node.children;
		if (children === null) children = node.children = /* @__PURE__ */ new Map();
		let child = children.get(key);
		if (child === void 0) children.set(key, child = newNode());
		if (isLeaf(childRec)) {
			if (child.regs === null) child.regs = [reg];
			else child.regs.push(reg);
			reg.entries++;
		} else add(child, childRec, reg);
	}
}
function compact(node) {
	const regs = node.regs;
	if (regs !== null) {
		let n = 0;
		for (let i = 0; i < regs.length; i++) {
			const reg = regs[i];
			if (reg.live) regs[n++] = reg;
		}
		if (n === 0) node.regs = null;
		else regs.length = n;
	}
	const children = node.children;
	if (children !== null) {
		for (const [key, child] of children) if (compact(child)) children.delete(key);
		if (children.size === 0) node.children = null;
	}
	return node.regs === null && node.children === null;
}
function createSegmentIndex() {
	const all = /* @__PURE__ */ new Map();
	const wildcards = /* @__PURE__ */ new Set();
	const root = newNode();
	let liveEntries = 0;
	let deadEntries = 0;
	let stamp = 0;
	const addRegs = (node, hits) => {
		const regs = node.regs;
		if (regs === null) return;
		for (let i = 0; i < regs.length; i++) {
			const reg = regs[i];
			if (reg.live && reg.stamp !== stamp) {
				reg.stamp = stamp;
				hits.push(reg.sub);
			}
		}
	};
	const addSubtree = (node, hits) => {
		addRegs(node, hits);
		if (node.children !== null) for (const child of node.children.values()) addSubtree(child, hits);
	};
	const collectChanged = (node, prev, next, hits) => {
		for (const [key, child] of node.children) {
			const pv = prev[key];
			const nv = next[key];
			if (Object.is(pv, nv) && (pv !== void 0 || key in prev === key in next)) continue;
			addRegs(child, hits);
			if (child.children === null) continue;
			if (isPlainObject(pv) && isPlainObject(nv)) collectChanged(child, pv, nv, hits);
			else for (const grandchild of child.children.values()) addSubtree(grandchild, hits);
		}
	};
	const index = {
		register(sub) {
			if (all.has(sub)) return;
			const reg = {
				sub,
				live: true,
				stamp: 0,
				entries: 0
			};
			all.set(sub, reg);
			const paths = sub.paths;
			if (paths === null || isLeaf(paths)) wildcards.add(sub);
			else {
				add(root, paths, reg);
				liveEntries += reg.entries;
			}
		},
		unregister(sub) {
			const reg = all.get(sub);
			if (reg === void 0) return;
			all.delete(sub);
			reg.live = false;
			if (reg.entries === 0) {
				wildcards.delete(sub);
				return;
			}
			liveEntries -= reg.entries;
			deadEntries += reg.entries;
			if (deadEntries > liveEntries) {
				compact(root);
				deadEntries = 0;
			}
		},
		collect(prev, next) {
			if (all.size === 0) return EMPTY;
			if (!isPlainObject(prev) || !isPlainObject(next)) return Array.from(all.keys());
			const hits = Array.from(wildcards);
			if (root.children !== null) {
				stamp++;
				collectChanged(root, prev, next, hits);
			}
			return hits.length > 0 ? hits : EMPTY;
		}
	};
	if (process.env.NODE_ENV !== "production") Object.assign(index, { size: () => all.size });
	return index;
}
//#endregion
//#region src/signals/sweepPolicy.ts
const NOTHING = [];
/**
* Sweeps a path once it has gone `dispatches` dispatches (and `ms`
* milliseconds) without a read. With `growth`, a path read again after
* its sweep keeps a longer delay for its next release. A swept path that
* is not read again within one more delay is forgotten, so paths that
* never return cost a bounded amount.
*/
function delayedSweepPolicy({ dispatches, ms = 0, growth = 1, maxDispatches = dispatches }) {
	return () => {
		const records = /* @__PURE__ */ new Map();
		let ticks = 0;
		return {
			released(path, _weight, now) {
				const record = records.get(path);
				if (record === void 0) records.set(path, {
					state: "held",
					delay: dispatches,
					at: ticks,
					time: now
				});
				else {
					record.state = "held";
					record.at = ticks;
					record.time = now;
				}
			},
			read(path) {
				const record = records.get(path);
				if (record === void 0) return;
				if (record.state === "swept") {
					record.state = "live";
					record.delay = Math.min(record.delay * growth, maxDispatches);
				} else if (record.delay === dispatches) records.delete(path);
				else record.state = "live";
			},
			forget(path) {
				var _records$get;
				if (records.size === 0) return;
				if (((_records$get = records.get(path)) === null || _records$get === void 0 ? void 0 : _records$get.state) !== "swept") records.delete(path);
			},
			tick(now) {
				ticks++;
				if (records.size === 0) return NOTHING;
				const due = [];
				for (const [path, record] of records) {
					if (record.state === "live" || record.at + record.delay > ticks) continue;
					if (record.state === "swept") records.delete(path);
					else if (now - record.time >= ms) {
						due.push(path);
						if (growth === 1) records.delete(path);
						else {
							record.state = "swept";
							record.at = ticks;
						}
					}
				}
				return due;
			},
			size: () => records.size,
			drain() {
				const paths = [];
				for (const [path, record] of records) if (record.state === "held") paths.push(path);
				records.clear();
				return paths;
			}
		};
	};
}
const defaultSweepPolicy = /* @__PURE__ */ delayedSweepPolicy({
	dispatches: 16,
	ms: 100
});
//#endregion
//#region src/signals/pathSignalRegistry.ts
/**
* Build the path key for a column signal.
* Uses `{*}` as the element segment — it can never collide with real
* object keys or identity paths (`{keyField:value}`).
* @param arrayPath - Path to the array in the state tree
* @param prop - Element property name being tracked
* @returns The column signal path key
*/
function buildColumnPath(arrayPath, prop) {
	return arrayPath + ".{*}." + encodePathSegment(prop);
}
/**
* Build the path key for a structural signal.
* Uses `@@` segments (like `@@keys`) that can't collide with real keys.
* @param arrayPath - Path to the array in the state tree
* @param kind - The structural change kind
* @returns The structural signal path key
*/
function buildStructurePath(arrayPath, kind) {
	return arrayPath + ".@@" + kind;
}
function bumpVersion(sig) {
	const current = sig.get();
	sig.set(typeof current === "number" ? current + 1 : 0);
}
const PRUNED = /* @__PURE__ */ Symbol("pruned");
function incrementPrefixes(prefixCounts, pathKey) {
	prefixCounts.set(pathKey, (prefixCounts.get(pathKey) || 0) + 1);
	let idx = pathKey.lastIndexOf(".");
	while (idx !== -1) {
		const prefix = pathKey.substring(0, idx);
		prefixCounts.set(prefix, (prefixCounts.get(prefix) || 0) + 1);
		idx = prefix.lastIndexOf(".");
	}
}
function decrementPrefixes(prefixCounts, pathKey) {
	let count = prefixCounts.get(pathKey);
	if (count !== void 0) {
		if (count <= 1) prefixCounts.delete(pathKey);
		else prefixCounts.set(pathKey, count - 1);
	}
	let idx = pathKey.lastIndexOf(".");
	while (idx !== -1) {
		const prefix = pathKey.substring(0, idx);
		count = prefixCounts.get(prefix);
		if (count !== void 0) {
			if (count <= 1) prefixCounts.delete(prefix);
			else prefixCounts.set(prefix, count - 1);
		}
		idx = prefix.lastIndexOf(".");
	}
}
function createPathSignalRegistry(engine, { sweepPolicy = defaultSweepPolicy, now = Date.now } = {}) {
	initCounters();
	const policy = sweepPolicy();
	let time = now();
	const signals = /* @__PURE__ */ new Map();
	const prefixCounts = /* @__PURE__ */ new Map();
	const prefixOnlyPaths = /* @__PURE__ */ new Set();
	const childIndex = /* @__PURE__ */ new Map();
	const arrays = /* @__PURE__ */ new Map();
	function forgetArraySignal(pathKey) {
		var _rec$structures;
		const dot = pathKey.lastIndexOf(".");
		if (dot === -1) return;
		let arrayPath = pathKey.substring(0, dot);
		const isColumn = arrayPath.endsWith(".{*}");
		if (isColumn) arrayPath = arrayPath.substring(0, arrayPath.length - 4);
		const rec = arrays.get(arrayPath);
		if (rec === void 0) return;
		if (isColumn) {
			var _rec$columns;
			if (((_rec$columns = rec.columns) === null || _rec$columns === void 0 ? void 0 : _rec$columns.delete(pathKey)) && rec.columns.size === 0) rec.columns = void 0;
		} else if (((_rec$structures = rec.structures) === null || _rec$structures === void 0 ? void 0 : _rec$structures.delete(pathKey)) && rec.structures.size === 0) rec.structures = void 0;
		if (!rec.keyField && !rec.columns && !rec.structures) arrays.delete(arrayPath);
	}
	function recordFor(arrayPath) {
		let rec = arrays.get(arrayPath);
		if (rec === void 0) {
			rec = {};
			arrays.set(arrayPath, rec);
		}
		return rec;
	}
	function addToChildIndex(pathKey) {
		const idx = pathKey.lastIndexOf(".");
		if (idx === -1) return;
		const parent = pathKey.substring(0, idx);
		let children = childIndex.get(parent);
		if (!children) {
			children = /* @__PURE__ */ new Set();
			childIndex.set(parent, children);
			addToChildIndex(parent);
		}
		children.add(pathKey);
	}
	function detachFromParent(pathKey) {
		const idx = pathKey.lastIndexOf(".");
		if (idx === -1) return;
		const parent = pathKey.substring(0, idx);
		const siblings = childIndex.get(parent);
		if (siblings === void 0) return;
		siblings.delete(pathKey);
		if (siblings.size === 0) childIndex.delete(parent);
	}
	function dropEmptyAncestors(pathKey) {
		let idx = pathKey.lastIndexOf(".");
		while (idx !== -1) {
			const parent = pathKey.substring(0, idx);
			if (signals.has(parent) || childIndex.has(parent)) return;
			if (prefixOnlyPaths.delete(parent)) decrementPrefixes(prefixCounts, parent);
			arrays.delete(parent);
			detachFromParent(parent);
			policy.forget(parent);
			pathKey = parent;
			idx = parent.lastIndexOf(".");
		}
	}
	const pendingReleases = /* @__PURE__ */ new Set();
	function depthOf(path) {
		let depth = 0;
		for (let i = 0; i < path.length; i++) if (path.charCodeAt(i) === 46) depth++;
		return depth;
	}
	/**
	* Remove every path under and including `path` that has no signal at or
	* below it. Returns how many prefix-only registrations were removed,
	* which is the prefix-count decrement owed by each ancestor of `path`.
	*/
	function sweepSignalless(path) {
		let removed = 0;
		const children = childIndex.get(path);
		if (children !== void 0) for (const child of Array.from(children)) removed += sweepSignalless(child);
		if (signals.has(path) || childIndex.has(path)) {
			if (removed !== 0) {
				const current = prefixCounts.get(path);
				if (current !== void 0) {
					if (current <= removed) prefixCounts.delete(path);
					else prefixCounts.set(path, current - removed);
				}
			}
			return removed;
		}
		if (prefixOnlyPaths.delete(path)) removed++;
		prefixCounts.delete(path);
		detachFromParent(path);
		arrays.delete(path);
		policy.forget(path);
		return removed;
	}
	/**
	* Apply the prefix decrements and child-index unlinking owed by every
	* released path in one deepest-first pass, so a subtree unmounting
	* visits each shared ancestor once instead of once per release. Each
	* path's owed count is the sum from its released descendants and is
	* passed up to its parent after it is applied.
	*
	* Childless paths are removed along the way: prefix-only paths (from
	* `ensurePrefix`, which never get a signal and so never get released)
	* once only their own registration is left, and paths whose signal is
	* gone. Never touches a signal, so it is safe to run mid-`unlink`.
	*
	* A released path left with children and no signal is handed to the
	* sweep policy. Paths in `sweep` lose every signal-less descendant
	* first.
	*/
	function flushReleases(sweep) {
		const owed = /* @__PURE__ */ new Map();
		const byDepth = [];
		function addOwed(path, count) {
			const prev = owed.get(path);
			if (prev !== void 0) {
				owed.set(path, prev + count);
				return;
			}
			owed.set(path, count);
			const depth = depthOf(path);
			const bucket = byDepth[depth];
			if (bucket === void 0) byDepth[depth] = [path];
			else bucket.push(path);
		}
		for (const path of pendingReleases) addOwed(path, 1);
		if (sweep !== void 0) for (const path of sweep) addOwed(path, 0);
		const released = new Set(pendingReleases);
		pendingReleases.clear();
		for (let depth = byDepth.length - 1; depth >= 0; depth--) {
			const bucket = byDepth[depth];
			if (bucket === void 0) continue;
			for (const path of bucket) {
				let count = owed.get(path);
				if (sweep === null || sweep === void 0 ? void 0 : sweep.has(path)) {
					const children = childIndex.get(path);
					if (children !== void 0) for (const child of Array.from(children)) count += sweepSignalless(child);
				}
				const current = prefixCounts.get(path);
				if (current !== void 0) {
					if (current <= count) prefixCounts.delete(path);
					else prefixCounts.set(path, current - count);
				}
				if (released.has(path) && !signals.has(path) && childIndex.has(path)) {
					var _prefixCounts$get;
					policy.released(path, (_prefixCounts$get = prefixCounts.get(path)) !== null && _prefixCounts$get !== void 0 ? _prefixCounts$get : 0, time);
				}
				if (!childIndex.has(path)) {
					if (prefixOnlyPaths.has(path)) {
						var _prefixCounts$get2;
						if (((_prefixCounts$get2 = prefixCounts.get(path)) !== null && _prefixCounts$get2 !== void 0 ? _prefixCounts$get2 : 0) <= 1) {
							prefixOnlyPaths.delete(path);
							prefixCounts.delete(path);
							detachFromParent(path);
							arrays.delete(path);
							policy.forget(path);
							count += 1;
						}
					} else if (!signals.has(path)) {
						detachFromParent(path);
						arrays.delete(path);
						policy.forget(path);
					}
				}
				const dot = path.lastIndexOf(".");
				if (dot !== -1) addOwed(path.substring(0, dot), count);
			}
		}
	}
	function sweep(paths) {
		if (paths.length === 0) return;
		const stale = /* @__PURE__ */ new Set();
		for (const path of paths) if (!signals.has(path)) stale.add(path);
		if (stale.size !== 0) flushReleases(stale);
	}
	const registry = {
		startReconcile() {
			time = now();
			if (pendingReleases.size !== 0) flushReleases();
			sweep(policy.tick(time));
		},
		getOrCreate(pathKey, currentValue) {
			let sig = signals.get(pathKey);
			if (!sig) {
				if (pendingReleases.size !== 0) flushReleases();
				const initialValue = isObjectOrArray(currentValue) ? 0 : currentValue;
				sig = engine.signal(initialValue, registry, pathKey);
				if (counters !== null) counters.signalsCreated++;
				signals.set(pathKey, sig);
				addToChildIndex(pathKey);
				if (prefixOnlyPaths.has(pathKey)) prefixOnlyPaths.delete(pathKey);
				else {
					incrementPrefixes(prefixCounts, pathKey);
					policy.read(pathKey, time);
				}
			}
			return sig;
		},
		ensurePrefix(pathKey) {
			if (signals.has(pathKey) || prefixOnlyPaths.has(pathKey)) return;
			if (pendingReleases.size !== 0) flushReleases();
			const hadChildren = childIndex.has(pathKey);
			prefixOnlyPaths.add(pathKey);
			addToChildIndex(pathKey);
			incrementPrefixes(prefixCounts, pathKey);
			policy.read(pathKey, time);
			if (hadChildren) {
				var _prefixCounts$get3;
				policy.released(pathKey, (_prefixCounts$get3 = prefixCounts.get(pathKey)) !== null && _prefixCounts$get3 !== void 0 ? _prefixCounts$get3 : 0, time);
			}
		},
		update(pathKey, newValue) {
			const sig = signals.get(pathKey);
			if (!sig) return;
			if (isObjectOrArray(newValue)) bumpVersion(sig);
			else sig.set(newValue);
		},
		prune(pathKey) {
			if (pendingReleases.size !== 0) flushReleases();
			const stack = [pathKey];
			while (stack.length > 0) {
				const key = stack.pop();
				arrays.delete(key);
				policy.forget(key);
				const children = childIndex.get(key);
				if (children) {
					for (const child of children) stack.push(child);
					childIndex.delete(key);
				}
				if (signals.has(key)) {
					signals.get(key).set(PRUNED);
					signals.delete(key);
					if (counters !== null) counters.signalsReleased++;
					if (arrays.size !== 0) forgetArraySignal(key);
					decrementPrefixes(prefixCounts, key);
				} else if (prefixOnlyPaths.has(key)) {
					prefixOnlyPaths.delete(key);
					decrementPrefixes(prefixCounts, key);
				}
			}
			detachFromParent(pathKey);
			dropEmptyAncestors(pathKey);
		},
		release(pathKey, node) {
			if (signals.get(pathKey) !== node) return;
			signals.delete(pathKey);
			if (counters !== null) counters.signalsReleased++;
			if (arrays.size !== 0) forgetArraySignal(pathKey);
			pendingReleases.add(pathKey);
		},
		pruneChildren(pathKey) {
			if (pendingReleases.size !== 0) flushReleases();
			const children = childIndex.get(pathKey);
			if (!children) return;
			for (const child of Array.from(children)) registry.prune(child);
		},
		hasPrefix(prefix) {
			if (pendingReleases.size !== 0) flushReleases();
			return (prefixCounts.get(prefix) || 0) > 0;
		},
		segmentIndex: createSegmentIndex(),
		evaluation: {
			tracker: null,
			epoch: 0,
			proxyCache: /* @__PURE__ */ new WeakMap(),
			rootPathKeyCache: /* @__PURE__ */ new Map()
		},
		keyFieldFor(arrayPath, sample) {
			if (pendingReleases.size !== 0) flushReleases();
			const rec = arrays.get(arrayPath);
			if ((rec === null || rec === void 0 ? void 0 : rec.keyField) !== void 0) return rec.keyField;
			const keyField = findKeyField(sample);
			if (keyField !== void 0) {
				if (rec !== void 0) rec.keyField = keyField;
				else arrays.set(arrayPath, { keyField });
			}
			return keyField;
		},
		getArrayRecord(arrayPath) {
			return arrays.get(arrayPath);
		},
		trackColumn(arrayPath, prop) {
			var _rec$columns2;
			registry.ensurePrefix(arrayPath + ".{*}");
			const columnPath = buildColumnPath(arrayPath, prop);
			const sig = registry.getOrCreate(columnPath, 0);
			const rec = recordFor(arrayPath);
			((_rec$columns2 = rec.columns) !== null && _rec$columns2 !== void 0 ? _rec$columns2 : rec.columns = /* @__PURE__ */ new Map()).set(columnPath, prop);
			return sig;
		},
		bumpColumn(columnPath) {
			const sig = signals.get(columnPath);
			if (sig) bumpVersion(sig);
		},
		trackStructure(arrayPath, kind) {
			var _rec$structures2;
			const structurePath = buildStructurePath(arrayPath, kind);
			const sig = registry.getOrCreate(structurePath, 0);
			const rec = recordFor(arrayPath);
			((_rec$structures2 = rec.structures) !== null && _rec$structures2 !== void 0 ? _rec$structures2 : rec.structures = /* @__PURE__ */ new Map()).set(structurePath, kind);
			return sig;
		},
		bumpStructure(arrayPath, kind) {
			const sig = signals.get(buildStructurePath(arrayPath, kind));
			if (sig) bumpVersion(sig);
		}
	};
	if (process.env.NODE_ENV !== "production") {
		const countEntries = () => {
			if (pendingReleases.size !== 0) flushReleases();
			let columns = 0;
			let structures = 0;
			for (const rec of arrays.values()) {
				var _rec$columns$size, _rec$columns3, _rec$structures$size, _rec$structures3;
				columns += (_rec$columns$size = (_rec$columns3 = rec.columns) === null || _rec$columns3 === void 0 ? void 0 : _rec$columns3.size) !== null && _rec$columns$size !== void 0 ? _rec$columns$size : 0;
				structures += (_rec$structures$size = (_rec$structures3 = rec.structures) === null || _rec$structures3 === void 0 ? void 0 : _rec$structures3.size) !== null && _rec$structures$size !== void 0 ? _rec$structures$size : 0;
			}
			return {
				signals: signals.size,
				prefixCounts: prefixCounts.size,
				prefixOnlyPaths: prefixOnlyPaths.size,
				childIndex: childIndex.size,
				arrays: arrays.size,
				columns,
				structures,
				segmentSubs: registry.segmentIndex.size()
			};
		};
		Object.assign(registry, {
			size: () => signals.size,
			has: (pathKey) => signals.has(pathKey),
			debugPaths: () => Array.from(signals.keys()).sort(),
			debugStats() {
				if (pendingReleases.size !== 0) flushReleases();
				sweep(policy.drain());
				return countEntries();
			},
			debugStatsWithoutSweep: () => _objectSpread2(_objectSpread2({}, countEntries()), {}, { sweepRecords: policy.size() })
		});
	}
	return registry;
}
//#endregion
//#region src/signals/diff.ts
/**
* Diff a plain object: recurse into changed properties.
* Separated from the main dispatcher for V8 monomorphic optimization.
* @param prev - Previous object state
* @param next - Next object state
* @param parentPath - Dot-separated path to this object in the state tree
* @param registry - Signal registry to update
* @returns void
*/
function diffObject(prev, next, parentPath, registry) {
	const nextKeys = Object.keys(next);
	const prevKeys = Object.keys(prev);
	let keysChanged = prevKeys.length !== nextKeys.length;
	if (parentPath) registry.update(parentPath, next);
	for (let i = 0; i < nextKeys.length; i++) {
		const key = nextKeys[i];
		if (!keysChanged && key !== prevKeys[i]) keysChanged = true;
		const prevVal = prev[key];
		const nextVal = next[key];
		if (prevVal === nextVal || prevVal !== prevVal && nextVal !== nextVal) continue;
		const childPath = joinPath(parentPath, encodePathSegment(key));
		if (registry.hasPrefix(childPath)) diffAndUpdateSignals(prevVal, nextVal, childPath, registry);
	}
	if (keysChanged) {
		registry.update(keysMetaPath(parentPath), nextKeys);
		for (let i = 0; i < prevKeys.length; i++) if (!(prevKeys[i] in next)) registry.prune(joinPath(parentPath, encodePathSegment(prevKeys[i])));
	}
}
/**
* Diff an array: detect key field and dispatch to identity or index based.
* Separated from the main dispatcher for V8 monomorphic optimization.
* @param prev - Previous array state
* @param next - Next array state
* @param parentPath - Dot-separated path to this array in the state tree
* @param registry - Signal registry to update
* @returns void
*/
function diffArray(prev, next, parentPath, registry) {
	if (parentPath) registry.update(parentPath, next);
	if (prev.length !== next.length) {
		registry.update(keysMetaPath(parentPath), next);
		registry.update(joinPath(parentPath, "length"), next.length);
	}
	const keyField = registry.keyFieldFor(parentPath, next[0]);
	if (keyField !== void 0) diffArrayByKey(prev, next, parentPath, registry, keyField);
	else diffArrayByIndex(prev, next, parentPath, registry);
}
/**
* Compare one surviving element's tracked column properties and fire
* column signals for any that changed. Non-object elements fire all
* remaining columns (can't shallow-compare — err toward firing).
* @param prevItem - Previous element value
* @param nextItem - Next element value
* @param registry - Signal registry to update
* @param cols - Tracked columns for this array: column path → property
* @param fired - Column paths already fired (dedup across elements)
* @returns void
*/
function bumpColumnsForElement(prevItem, nextItem, registry, cols, fired) {
	if (prevItem !== null && nextItem !== null && typeof prevItem === "object" && typeof nextItem === "object") for (const [path, prop] of cols) {
		if (fired.has(path)) continue;
		if (prevItem[prop] !== nextItem[prop]) {
			registry.bumpColumn(path);
			fired.add(path);
		}
	}
	else for (const path of cols.keys()) if (!fired.has(path)) {
		registry.bumpColumn(path);
		fired.add(path);
	}
}
/**
* Walk prev and next state trees, updating path signals for changed values.
* Only visits subtrees that have tracked signals (registered paths).
* Exploits Immer's structural sharing: `prev === next` skips entire subtrees.
*
* Dispatches to monomorphic helpers (diffObject/diffArray) for V8 optimization.
* @param prev - Previous state value
* @param next - Next state value
* @param parentPath - Dot-separated path to this node in the state tree
* @param registry - Signal registry to update
* @returns void
*/
function diffAndUpdateSignals(prev, next, parentPath, registry) {
	if (prev === next || prev !== prev && next !== next) return;
	if (isPlainObject(prev) && isPlainObject(next)) {
		diffObject(prev, next, parentPath, registry);
		return;
	}
	if (Array.isArray(prev) && Array.isArray(next)) {
		diffArray(prev, next, parentPath, registry);
		return;
	}
	if (parentPath) registry.update(parentPath, next);
	if (prev !== null && typeof prev === "object") {
		if (next === null || typeof next !== "object") registry.prune(parentPath);
		else registry.pruneChildren(parentPath);
	}
}
/**
* Identity-based array diffing. Matches elements by their key field value.
* When an entity moves indices but content is unchanged (prev === next via
* structural sharing), the identity-based signal path stays the same and
* no signal updates are needed.
* @param prev - Previous array state
* @param next - Next array state
* @param parentPath - Dot-separated path to this array in the state tree
* @param registry - Signal registry to update
* @param keyField - Property that identifies elements
* @returns void
*/
function diffArrayByKey(prev, next, parentPath, registry, keyField) {
	const rec = registry.getArrayRecord(parentPath);
	const cols = rec === null || rec === void 0 ? void 0 : rec.columns;
	const fired = cols ? /* @__PURE__ */ new Set() : null;
	const structs = rec === null || rec === void 0 ? void 0 : rec.structures;
	if (prev.length === next.length) {
		let usedFastPath = true;
		for (let i = 0; i < next.length; i++) {
			if (prev[i] === next[i]) continue;
			const prevKv = getKeyValue(prev[i], keyField);
			const nextKv = getKeyValue(next[i], keyField);
			if (prevKv === void 0 || nextKv === void 0 || prevKv !== nextKv) {
				usedFastPath = false;
				break;
			}
			const identityPath = buildIdentityPath(parentPath, keyField, nextKv);
			if (registry.hasPrefix(identityPath)) diffAndUpdateSignals(prev[i], next[i], identityPath, registry);
			if (fired && cols) bumpColumnsForElement(prev[i], next[i], registry, cols, fired);
		}
		if (usedFastPath) return;
	}
	const minLen = Math.min(prev.length, next.length);
	let startIdx = 0;
	while (startIdx < minLen && prev[startIdx] === next[startIdx]) startIdx++;
	if (startIdx === minLen && next.length >= prev.length) {
		if (structs && next.length > prev.length) registry.bumpStructure(parentPath, "append");
		for (let i = startIdx; i < next.length; i++) {
			const nextItem = next[i];
			const kv = getKeyValue(nextItem, keyField);
			const elementPath = kv !== void 0 ? buildIdentityPath(parentPath, keyField, kv) : joinPath(parentPath, i);
			if (registry.hasPrefix(elementPath)) diffAndUpdateSignals(void 0, nextItem, elementPath, registry);
		}
		return;
	}
	if (startIdx === minLen && prev.length > next.length) {
		if (structs) registry.bumpStructure(parentPath, "remove");
		for (let i = startIdx; i < prev.length; i++) {
			const kv = getKeyValue(prev[i], keyField);
			registry.prune(kv !== void 0 ? buildIdentityPath(parentPath, keyField, kv) : joinPath(parentPath, i));
		}
		return;
	}
	const prevByKey = /* @__PURE__ */ new Map();
	let prevKeylessFrom = -1;
	for (let i = 0; i < prev.length; i++) {
		const kv = getKeyValue(prev[i], keyField);
		if (kv !== void 0) prevByKey.set(kv, prev[i]);
		else if (prevKeylessFrom === -1 && i >= startIdx) prevKeylessFrom = i;
	}
	const seenPrevKeys = /* @__PURE__ */ new Set();
	for (let i = 0; i < startIdx; i++) {
		const kv = getKeyValue(prev[i], keyField);
		if (kv !== void 0) seenPrevKeys.add(kv);
	}
	let addedAny = false;
	let middleInsert = false;
	let reorder = false;
	let survivorCount = 0;
	let sawUnkeyed = false;
	let pi = startIdx;
	for (let i = startIdx; i < next.length; i++) {
		const nextItem = next[i];
		const kv = getKeyValue(nextItem, keyField);
		if (kv === void 0) {
			sawUnkeyed = true;
			const childPath = joinPath(parentPath, i);
			const prevItem = i < prev.length ? prev[i] : void 0;
			if (prevItem !== nextItem) {
				if (registry.hasPrefix(childPath)) diffAndUpdateSignals(getKeyValue(prevItem, keyField) === void 0 ? prevItem : void 0, nextItem, childPath, registry);
				if (fired && cols) bumpColumnsForElement(prevItem, nextItem, registry, cols, fired);
			}
			continue;
		}
		const prevItem = prevByKey.get(kv);
		const isSurvivor = prevItem !== void 0;
		if (isSurvivor) {
			survivorCount++;
			if (addedAny) middleInsert = true;
			if (structs && !reorder) {
				while (pi < prev.length && getKeyValue(prev[pi], keyField) !== kv) pi++;
				if (pi >= prev.length) reorder = true;
				else pi++;
			}
		} else addedAny = true;
		if (prevItem === nextItem) {
			seenPrevKeys.add(kv);
			continue;
		}
		seenPrevKeys.add(kv);
		const identityPath = buildIdentityPath(parentPath, keyField, kv);
		if (isSurvivor) {
			if (registry.hasPrefix(identityPath)) diffAndUpdateSignals(prevItem, nextItem, identityPath, registry);
			if (fired && cols) bumpColumnsForElement(prevItem, nextItem, registry, cols, fired);
		} else if (registry.hasPrefix(identityPath)) diffAndUpdateSignals(void 0, nextItem, identityPath, registry);
	}
	for (const kv of prevByKey.keys()) if (!seenPrevKeys.has(kv)) {
		const identityPath = buildIdentityPath(parentPath, keyField, kv);
		registry.prune(identityPath);
	}
	if (prevKeylessFrom !== -1) {
		for (let i = prevKeylessFrom; i < prev.length; i++) if (prev[i] !== next[i] && getKeyValue(prev[i], keyField) === void 0 && (i >= next.length || getKeyValue(next[i], keyField) !== void 0)) registry.prune(joinPath(parentPath, i));
	}
	if (structs) {
		const removedAny = prev.length - startIdx > survivorCount;
		if (sawUnkeyed) {
			registry.bumpStructure(parentPath, "append");
			registry.bumpStructure(parentPath, "insertOrReorder");
			registry.bumpStructure(parentPath, "remove");
		} else {
			if (addedAny) registry.bumpStructure(parentPath, "append");
			if (middleInsert || reorder) registry.bumpStructure(parentPath, "insertOrReorder");
			if (removedAny) registry.bumpStructure(parentPath, "remove");
		}
	}
}
/**
* Index-based array diffing (original algorithm).
* Used for primitive arrays or arrays without a detectable key field.
* @param prev - Previous array state
* @param next - Next array state
* @param parentPath - Dot-separated path to this array in the state tree
* @param registry - Signal registry to update
* @returns void
*/
function diffArrayByIndex(prev, next, parentPath, registry) {
	const rec = registry.getArrayRecord(parentPath);
	const cols = rec === null || rec === void 0 ? void 0 : rec.columns;
	const fired = cols ? /* @__PURE__ */ new Set() : null;
	if (prev.length !== next.length) {
		if (rec === null || rec === void 0 ? void 0 : rec.structures) {
			registry.bumpStructure(parentPath, "append");
			registry.bumpStructure(parentPath, "insertOrReorder");
			registry.bumpStructure(parentPath, "remove");
		}
		if (cols) for (const path of cols.keys()) registry.bumpColumn(path);
	}
	const minLen = Math.min(prev.length, next.length);
	for (let i = 0; i < minLen; i++) if (prev[i] !== next[i]) {
		const childPath = joinPath(parentPath, i);
		if (registry.hasPrefix(childPath)) diffAndUpdateSignals(prev[i], next[i], childPath, registry);
		if (fired && cols && prev.length === next.length) bumpColumnsForElement(prev[i], next[i], registry, cols, fired);
	}
	for (let i = minLen; i < next.length; i++) {
		const childPath = joinPath(parentPath, i);
		if (registry.hasPrefix(childPath)) diffAndUpdateSignals(void 0, next[i], childPath, registry);
	}
	for (let i = next.length; i < prev.length; i++) registry.prune(joinPath(parentPath, i));
}
/**
* Wrapper that batches all signal updates into a single propagation pass.
* @param prev - Previous state
* @param next - Next state
* @param registry - Signal registry to update
* @param engine - Signal engine for batching
*/
function reconcileState(prev, next, registry, engine) {
	if (prev === next) return;
	registry.startReconcile();
	engine.batch(() => {
		diffAndUpdateSignals(prev, next, "", registry);
	});
}
//#endregion
//#region node_modules/alien-signals/esm/system.mjs
function createReactiveSystem({ update, notify, unwatched }) {
	return {
		link,
		unlink,
		propagate,
		checkDirty,
		shallowPropagate
	};
	function link(dep, sub, version) {
		const prevDep = sub.depsTail;
		if (prevDep !== void 0 && prevDep.dep === dep) return;
		const nextDep = prevDep !== void 0 ? prevDep.nextDep : sub.deps;
		if (nextDep !== void 0 && nextDep.dep === dep) {
			nextDep.version = version;
			sub.depsTail = nextDep;
			return;
		}
		const prevSub = dep.subsTail;
		if (prevSub !== void 0 && prevSub.version === version && prevSub.sub === sub) return;
		const newLink = sub.depsTail = dep.subsTail = {
			version,
			dep,
			sub,
			prevDep,
			nextDep,
			prevSub,
			nextSub: void 0
		};
		if (nextDep !== void 0) nextDep.prevDep = newLink;
		if (prevDep !== void 0) prevDep.nextDep = newLink;
		else sub.deps = newLink;
		if (prevSub !== void 0) prevSub.nextSub = newLink;
		else dep.subs = newLink;
	}
	function unlink(link, sub = link.sub) {
		const { dep, prevDep, nextDep, nextSub, prevSub } = link;
		if (nextDep !== void 0) nextDep.prevDep = prevDep;
		else sub.depsTail = prevDep;
		if (prevDep !== void 0) prevDep.nextDep = nextDep;
		else sub.deps = nextDep;
		if (nextSub !== void 0) nextSub.prevSub = prevSub;
		else dep.subsTail = prevSub;
		if (prevSub !== void 0) prevSub.nextSub = nextSub;
		else if ((dep.subs = nextSub) === void 0) unwatched(dep);
		return nextDep;
	}
	function propagate(link, innerWrite) {
		let next = link.nextSub;
		let stack;
		top: do {
			const sub = link.sub;
			let flags = sub.flags;
			if (!(flags & 60)) {
				sub.flags = flags | 32;
				if (innerWrite) sub.flags |= 8;
			} else if (!(flags & 12)) flags = 0;
			else if (!(flags & 4)) sub.flags = flags & -9 | 32;
			else if (!(flags & 48) && isValidLink(link, sub)) {
				sub.flags = flags | 40;
				flags &= 1;
			} else flags = 0;
			if (flags & 2) notify(sub);
			if (flags & 1) {
				const subSubs = sub.subs;
				if (subSubs !== void 0) {
					const nextSub = (link = subSubs).nextSub;
					if (nextSub !== void 0) {
						stack = {
							value: next,
							prev: stack
						};
						next = nextSub;
					}
					continue;
				}
			}
			if ((link = next) !== void 0) {
				next = link.nextSub;
				continue;
			}
			while (stack !== void 0) {
				link = stack.value;
				stack = stack.prev;
				if (link !== void 0) {
					next = link.nextSub;
					continue top;
				}
			}
			break;
		} while (true);
	}
	function checkDirty(link, sub) {
		let stack;
		let checkDepth = 0;
		let dirty = false;
		top: do {
			const dep = link.dep;
			const flags = dep.flags;
			if (sub.flags & 16) dirty = true;
			else if ((flags & 17) === 17) {
				const subs = dep.subs;
				if (update(dep)) {
					if (subs.nextSub !== void 0) shallowPropagate(subs);
					dirty = true;
				}
			} else if ((flags & 33) === 33) {
				stack = {
					value: link,
					prev: stack
				};
				link = dep.deps;
				sub = dep;
				++checkDepth;
				continue;
			}
			if (!dirty) {
				const nextDep = link.nextDep;
				if (nextDep !== void 0) {
					link = nextDep;
					continue;
				}
			}
			while (checkDepth--) {
				link = stack.value;
				stack = stack.prev;
				if (dirty) {
					const subs = sub.subs;
					if (update(sub)) {
						if (subs.nextSub !== void 0) shallowPropagate(subs);
						sub = link.sub;
						continue;
					}
					dirty = false;
				} else sub.flags &= -33;
				sub = link.sub;
				const nextDep = link.nextDep;
				if (nextDep !== void 0) {
					link = nextDep;
					continue top;
				}
			}
			return dirty && !!sub.flags;
		} while (true);
	}
	function shallowPropagate(link) {
		do {
			const sub = link.sub;
			const flags = sub.flags;
			if ((flags & 48) === 32) {
				sub.flags = flags | 16;
				if ((flags & 6) === 2) notify(sub);
			}
		} while ((link = link.nextSub) !== void 0);
	}
	function isValidLink(checkLink, sub) {
		let link = sub.depsTail;
		while (link !== void 0) {
			if (link === checkLink) return true;
			link = link.prevDep;
		}
		return false;
	}
}
//#endregion
//#region src/signals/reactiveSystem.ts
/**
* Vendored effect layer for alien-signals.
*
* Adapted from `alien-signals/esm/index.mjs` (v3.2.1). The graph
* propagation itself is NOT vendored here — it is imported from the
* upstream `alien-signals/system` export, which the build bundles into
* dist (see `deps.alwaysBundle` in tsdown.config.mts). License notice
* in LICENSE.md.
*
* Why vendor at all: `createReactiveSystem` takes an `unwatched(node)`
* handler that fires the moment a node loses its last subscriber. That
* is exactly the fact `pathSignalRegistry` needs in order to release a
* path signal when the last component watching it unmounts. Upstream's
* `index.mjs` installs a handler whose plain-signal branch is
* deliberately empty, and it is installed once at module scope, so the
* information is unreachable through the published API at any price.
*
* Differences from upstream, all deliberate:
*
* - `trigger`, `isSignal`, `isComputed`, `isEffect`, `isEffectScope`,
*   `getActiveSub` and `getBatchDepth` are dropped. Nothing in this
*   package calls them.
* - `effectScope` is kept. `src/` never calls it, but
*   `SignalEngine.createScope()` is used by roughly twenty test call
*   sites and by the reconcile benchmark engine, so removing it would
*   mean rewriting those rather than saving meaningful code.
* - `effectOper` and `effectScopeOper` collapse into one `stopEffect`.
*   Upstream splits them only because the effect variant additionally
*   runs a cleanup; a scope simply has no cleanup to run.
* - Nodes are classes that expose `get`/`set` directly instead of
*   `Function.prototype.bind`-ed operators. The registry can then store
*   the node itself, which makes the `unwatched` -> `release` identity
*   check free and removes a wrapper allocation per tracked path.
* - `unwatched`'s plain-signal branch calls back into the owning
*   registry (see `SignalOwner`).
*
* `test/signals/internals/engine.spec.ts` asserts the shape of the
* upstream `system` export so a breaking change there fails loudly
* rather than silently.
*/
const Mutable = 1;
const Watching = 2;
const Dirty = 16;
const Pending = 32;
const HasChildEffect = 64;
let cycle = 0;
let runDepth = 0;
let batchDepth = 0;
let notifyIndex = 0;
let queuedLength = 0;
let activeSub;
const queued = [];
function isComputedNode(node) {
	return "getter" in node;
}
function isSignalNode(node) {
	return "currentValue" in node;
}
const system = /* @__PURE__ */ createReactiveSystem({
	update(node) {
		if (isComputedNode(node)) return updateComputed(node);
		if (isSignalNode(node)) return updateSignal(node);
		node.flags = Mutable;
		return true;
	},
	notify(node) {
		let effect = node;
		let insertIndex = queuedLength;
		let firstInsertedIndex = insertIndex;
		for (;;) {
			var _effect$subs;
			queued[insertIndex++] = effect;
			effect.flags &= -3;
			const next = (_effect$subs = effect.subs) === null || _effect$subs === void 0 ? void 0 : _effect$subs.sub;
			if (next === void 0 || !(next.flags & Watching)) break;
			effect = next;
		}
		queuedLength = insertIndex;
		while (firstInsertedIndex < --insertIndex) {
			const left = queued[firstInsertedIndex];
			queued[firstInsertedIndex++] = queued[insertIndex];
			queued[insertIndex] = left;
		}
	},
	unwatched(node) {
		if (isComputedNode(node)) {
			if (node.depsTail !== void 0) {
				node.flags = 17;
				disposeAllDepsInReverse(node);
			}
			return;
		}
		if (isSignalNode(node)) {
			const owner = node.ownerRegistry;
			if (owner !== void 0) owner.release(node.ownerPath, node);
			return;
		}
		stopEffect(node);
	}
});
var SignalNode = class {
	constructor(value, owner, path) {
		_defineProperty(this, "currentValue", void 0);
		_defineProperty(this, "pendingValue", void 0);
		_defineProperty(this, "subs", void 0);
		_defineProperty(this, "subsTail", void 0);
		_defineProperty(this, "flags", Mutable);
		_defineProperty(
			this,
			/** Set when the registry owns this node; drives release-on-unwatch. */
			"ownerRegistry",
			void 0
		);
		_defineProperty(this, "ownerPath", void 0);
		this.currentValue = value;
		this.pendingValue = value;
		this.ownerRegistry = owner;
		this.ownerPath = path !== null && path !== void 0 ? path : "";
	}
	get() {
		if (this.flags & Dirty) {
			if (updateSignal(this)) {
				const subs = this.subs;
				if (subs !== void 0) system.shallowPropagate(subs);
			}
		}
		const sub = activeSub;
		if (sub !== void 0) system.link(this, sub, cycle);
		return this.currentValue;
	}
	set(value) {
		if (this.pendingValue !== (this.pendingValue = value)) {
			this.flags = 17;
			const subs = this.subs;
			if (subs !== void 0) {
				system.propagate(subs, !!runDepth);
				if (!batchDepth) flush();
			}
		}
	}
};
var ComputedNode = class {
	constructor(getter) {
		_defineProperty(this, "value", void 0);
		_defineProperty(this, "subs", void 0);
		_defineProperty(this, "subsTail", void 0);
		_defineProperty(this, "deps", void 0);
		_defineProperty(this, "depsTail", void 0);
		_defineProperty(this, "flags", 0);
		_defineProperty(this, "getter", void 0);
		this.getter = getter;
	}
	get() {
		const flags = this.flags;
		if (flags & Dirty || flags & Pending && (system.checkDirty(this.deps, this) || (this.flags = flags & -33, false))) {
			if (updateComputed(this)) {
				const subs = this.subs;
				if (subs !== void 0) system.shallowPropagate(subs);
			}
		} else if (!flags) {
			this.flags = 5;
			const prevSub = setActiveSub(this);
			try {
				this.value = this.getter();
			} finally {
				activeSub = prevSub;
				this.flags &= -5;
			}
		}
		const sub = activeSub;
		if (sub !== void 0) system.link(this, sub, cycle);
		return this.value;
	}
};
function setActiveSub(sub) {
	const prevSub = activeSub;
	activeSub = sub;
	return prevSub;
}
function startBatch() {
	++batchDepth;
}
function endBatch() {
	if (!--batchDepth) flush();
}
function signal(initialValue, owner, path) {
	return new SignalNode(initialValue, owner, path);
}
function computed(getter) {
	return new ComputedNode(getter);
}
function effect(fn) {
	const e = {
		fn,
		cleanup: void 0,
		subs: void 0,
		subsTail: void 0,
		deps: void 0,
		depsTail: void 0,
		flags: 6
	};
	const prevSub = setActiveSub(e);
	if (prevSub !== void 0) {
		system.link(e, prevSub, 0);
		prevSub.flags |= HasChildEffect;
	}
	try {
		var _ref;
		++runDepth;
		e.cleanup = (_ref = e.fn()) !== null && _ref !== void 0 ? _ref : void 0;
	} finally {
		--runDepth;
		activeSub = prevSub;
		e.flags &= -5;
	}
	return () => stopEffect(e);
}
/**
* Run `fn` with a scope node installed as the active sub, so every
* effect created inside links itself to that scope. Stopping the scope
* unlinks those deps, which drops each child effect's last subscriber
* and cascades disposal through `unwatched`.
*
* @param fn - Runs once, immediately, with the scope active.
* @returns A dispose function that stops the scope and every effect
*   created inside it.
*/
function effectScope(fn) {
	const e = {
		deps: void 0,
		depsTail: void 0,
		subs: void 0,
		subsTail: void 0,
		flags: Mutable
	};
	const prevSub = setActiveSub(e);
	if (prevSub !== void 0) {
		system.link(e, prevSub, 0);
		prevSub.flags |= HasChildEffect;
	}
	try {
		fn();
	} finally {
		activeSub = prevSub;
	}
	return () => stopEffect(e);
}
/**
* Unlink any child effects this sub created on its previous run. They
* are re-created by the run that follows.
*
* @param sub - The effect or scope whose child effects are dropped.
* @returns Nothing.
*/
function unlinkChildEffects(sub) {
	let current = sub.depsTail;
	while (current !== void 0) {
		const prev = current.prevDep;
		const dep = current.dep;
		if (!isComputedNode(dep) && !isSignalNode(dep)) system.unlink(current, sub);
		current = prev;
	}
}
function updateComputed(c) {
	if (c.flags & HasChildEffect) unlinkChildEffects(c);
	c.depsTail = void 0;
	c.flags = 5;
	const prevSub = setActiveSub(c);
	try {
		++cycle;
		const oldValue = c.value;
		return oldValue !== (c.value = c.getter(oldValue));
	} finally {
		activeSub = prevSub;
		c.flags &= -5;
		purgeDeps(c);
	}
}
function updateSignal(s) {
	s.flags = Mutable;
	return s.currentValue !== (s.currentValue = s.pendingValue);
}
function run(e) {
	const flags = e.flags;
	if (flags & Dirty || flags & Pending && system.checkDirty(e.deps, e)) {
		if (flags & HasChildEffect) unlinkChildEffects(e);
		if (e.cleanup) {
			runCleanup(e);
			if (!e.flags) return;
		}
		e.depsTail = void 0;
		e.flags = 6;
		const prevSub = setActiveSub(e);
		try {
			var _ref2;
			++cycle;
			++runDepth;
			e.cleanup = (_ref2 = e.fn()) !== null && _ref2 !== void 0 ? _ref2 : void 0;
		} finally {
			--runDepth;
			activeSub = prevSub;
			e.flags &= -5;
			purgeDeps(e);
		}
	} else if (e.deps !== void 0) e.flags = Watching | flags & HasChildEffect;
}
function flush() {
	try {
		while (notifyIndex < queuedLength) {
			const effect = queued[notifyIndex];
			queued[notifyIndex++] = void 0;
			run(effect);
		}
	} finally {
		while (notifyIndex < queuedLength) {
			const effect = queued[notifyIndex];
			queued[notifyIndex++] = void 0;
			effect.flags |= 10;
		}
		notifyIndex = 0;
		queuedLength = 0;
	}
}
function runCleanup(e) {
	const cleanup = e.cleanup;
	e.cleanup = void 0;
	const prevSub = activeSub;
	activeSub = void 0;
	try {
		cleanup();
	} finally {
		activeSub = prevSub;
	}
}
/**
* Dispose an effect or an effect scope: drop its flags, unlink every
* dep it holds (which is what cascades `unwatched` down through
* computeds to path signals), detach it from its parent, then run its
* cleanup if it has one.
*
* @param e - The effect or scope node to dispose.
* @returns Nothing.
*/
function stopEffect(e) {
	e.flags = 0;
	disposeAllDepsInReverse(e);
	const sub = e.subs;
	if (sub !== void 0) system.unlink(sub);
	if (e.cleanup) runCleanup(e);
}
function disposeAllDepsInReverse(sub) {
	let current = sub.depsTail;
	while (current !== void 0) {
		const prev = current.prevDep;
		system.unlink(current, sub);
		current = prev;
	}
}
function purgeDeps(sub) {
	const depsTail = sub.depsTail;
	let dep = depsTail !== void 0 ? depsTail.nextDep : sub.deps;
	while (dep !== void 0) dep = system.unlink(dep, sub);
}
//#endregion
//#region src/signals/engine.ts
/**
* The engine backing `pathSignalRegistry` and `reconcileState`, built on
* the vendored reactive layer in `./reactiveSystem`.
*
* This is internal-only and is not part of the public API. It exists as
* an injection seam: the reconcile benchmark substitutes a
* no-propagation stub to measure pure diff cost, and unit tests use
* `createScope` to contain effects. Application code always gets this
* implementation.
*
* `signal` and `computed` return the graph nodes directly. The nodes
* implement `get`/`set` themselves, so there is no per-signal wrapper
* object or closure pair to allocate. That matters because one node
* exists per tracked state path.
*/
const alienEngine = {
	signal(value, owner, path) {
		return signal(value, owner, path);
	},
	computed(fn) {
		return computed(fn);
	},
	effect(fn) {
		return effect(fn);
	},
	batch(fn) {
		startBatch();
		try {
			fn();
		} finally {
			endBatch();
		}
	},
	createScope() {
		let dispose;
		return {
			run(fn) {
				let result;
				dispose = effectScope(() => {
					result = fn();
				});
				return result;
			},
			stop() {
				dispose === null || dispose === void 0 || dispose();
				dispose = void 0;
			}
		};
	}
};
const DEFAULT_PROMOTE_CAP = Infinity;
const nonNegative = (value) => typeof value === "number" && value >= 0 ? value : void 0;
function createPromotionPolicy(overrides = {}) {
	var _overrides$promoteAft, _overrides$promoteCap;
	return {
		promoteAfter: (_overrides$promoteAft = overrides.promoteAfter) !== null && _overrides$promoteAft !== void 0 ? _overrides$promoteAft : 1,
		promoteCap: (_overrides$promoteCap = overrides.promoteCap) !== null && _overrides$promoteCap !== void 0 ? _overrides$promoteCap : DEFAULT_PROMOTE_CAP,
		promotedThisDispatch: 0
	};
}
function readPromotionPolicy() {
	const globals = globalThis;
	return createPromotionPolicy({
		promoteAfter: globals.__REACT_REDUX_SIGNALS_COARSE_ONLY__ === true ? Infinity : nonNegative(globals.__REACT_REDUX_SIGNALS_PROMOTE_AFTER__),
		promoteCap: nonNegative(globals.__REACT_REDUX_SIGNALS_PROMOTE_CAP__)
	});
}
//#endregion
//#region src/signals/SignalProvider.tsx
function SignalProvider(providerProps) {
	if (process.env.NODE_ENV !== "production") {
		if (typeof useIsomorphicLayoutEffect !== "function") throw new Error("The React Redux `<SignalProvider>` component requires React hooks that are not available in a React Server Component. This usually means you are rendering `<SignalProvider>` in a Server Component. Add the `\"use client\"` directive to the top of the file that renders `<SignalProvider>` (or a parent that ends up rendering it) so it is treated as a Client Component. See https://react.dev/reference/rsc/use-client for more information.");
	}
	const { children, context, serverState, store } = providerProps;
	const signalState = React.useMemo(() => ({
		registry: createPathSignalRegistry(alienEngine),
		prevState: store.getState(),
		promotion: readPromotionPolicy()
	}), [store]);
	const registry = signalState.registry;
	const contextValue = React.useMemo(() => {
		const subscription = createSubscription(store);
		const baseContextValue = {
			store,
			subscription,
			getServerState: serverState != null ? () => serverState : void 0,
			registry,
			promotion: signalState.promotion
		};
		if (process.env.NODE_ENV === "production") return baseContextValue;
		else {
			const { identityFunctionCheck = "once", stabilityCheck = "once" } = providerProps;
			return Object.assign(baseContextValue, {
				stabilityCheck,
				identityFunctionCheck
			});
		}
	}, [
		store,
		serverState,
		registry,
		signalState
	]);
	useIsomorphicLayoutEffect(() => {
		const { subscription } = contextValue;
		const onStateChange = () => {
			const prev = signalState.prevState;
			const next = store.getState();
			signalState.prevState = next;
			reconcileState(prev, next, registry, alienEngine);
			if (prev !== next) {
				signalState.promotion.promotedThisDispatch = 0;
				if (counters !== null) counters.dispatches++;
				const hits = registry.segmentIndex.collect(prev, next);
				for (let i = 0; i < hits.length; i++) hits[i].onCoarseHit();
			}
			subscription.notifyNestedSubs();
		};
		subscription.onStateChange = onStateChange;
		subscription.trySubscribe();
		if (signalState.prevState !== store.getState()) onStateChange();
		return () => {
			subscription.tryUnsubscribe();
			subscription.onStateChange = void 0;
		};
	}, [contextValue, signalState]);
	const Context = context || ReactReduxContext;
	return /* @__PURE__ */ React.createElement(Context.Provider, { value: contextValue }, children);
}
//#endregion
//#region src/signals/mutationError.ts
/**
* Throw a descriptive error for a selector attempting to write to Redux
* state through one of the read-only proxies (probe guard, deep tracking
* proxy, or array scan recorder).
*
* Every write trap throws instead of returning `false`: `return false`
* only throws in strict-mode callers (with the engine's cryptic
* "'set' on proxy: trap returned falsish"), and silently no-ops in
* sloppy-mode code. Mutating state from a selector is always a bug, so
* it should fail loudly with a message that names the property.
* @param op - The kind of write that was attempted
* @param path - Dot-separated state path, or a bare property name when
*   the full path is unknown
* @returns Never returns — always throws a `TypeError`
*/
function throwStateMutationError(op, path) {
	const verb = op === "set" ? `assign to property '${path}' of` : op === "delete" ? `delete property '${path}' from` : op === "defineProperty" ? `define property '${path}' on` : "change the prototype of";
	throw new TypeError(`[react-redux] A selector attempted to ${verb} the Redux state. Selectors must not mutate state — treat state as read-only and return new values instead.`);
}
//#endregion
//#region src/signals/proxyIdentity.ts
/**
* Maps proxy objects to their path keys.
* Used by useSignalSelector to detect when a selector returns a proxy (object)
* and explicitly establish a dependency on that object's signal.
*/
const proxyPathMap = /* @__PURE__ */ new WeakMap();
/**
* Maps tracking proxies back to their raw target objects.
* Used to unwrap proxy arguments in array methods like includes/indexOf
* where identity comparison needs to work against raw array elements.
*/
const proxyTargetMap = /* @__PURE__ */ new WeakMap();
/**
* Maps scan-recorder proxies (used by array method callbacks) to their
* mutable holders. A recorder proxy is reused across all elements of a
* scan, reading from `holder.current`. unwrap() consults this map so
* identity comparisons inside callbacks can be unwrapped correctly.
*/
const recordingHolders = /* @__PURE__ */ new WeakMap();
/**
* Key that a probe proxy's get trap answers with its raw state object.
* Probe proxies are created on every coarse-tier selector run, so they
* identify themselves through this key instead of paying a WeakMap
* insert each time. Internal to the signals code, so no other object
* answers it.
*/
const PROBE_TARGET = /* @__PURE__ */ Symbol("probeTarget");
/**
* Get the raw state object behind a probe proxy, or undefined if the
* value is not one.
* @param value - The object to check
* @returns The probe proxy's raw state, or undefined
*/
function getProbeTarget(value) {
	return value[PROBE_TARGET];
}
/**
* Register a tracking proxy with its path and raw target.
* @param proxy - The tracking proxy
* @param target - The raw object it wraps
* @param path - The proxy's path key
* @returns void
*/
function registerTrackingProxy(proxy, target, path) {
	proxyPathMap.set(proxy, path);
	proxyTargetMap.set(proxy, target);
}
/**
* Register a proxy→target mapping for a proxy that has no path (the
* dev-mode probe write guards). Makes `unwrap` and `untrackResult` treat
* it like any tracking proxy.
* @param proxy - The proxy object
* @param target - The raw object it wraps
* @returns void
*/
function registerProxyTarget(proxy, target) {
	proxyTargetMap.set(proxy, target);
}
/**
* Register a scan-recorder proxy so unwrap() can resolve it to the
* element currently being scanned.
* @param proxy - The recorder proxy passed to array method callbacks
* @param holder - Mutable holder whose `current` is the raw element
* @returns void
*/
function registerRecordingHolder(proxy, holder) {
	recordingHolders.set(proxy, holder);
}
/**
* Get the path key associated with a tracking proxy, or undefined if not a proxy.
* @param value - The value to check
* @returns The path string, or undefined if not a tracking proxy
*/
function getProxyPath(value) {
	if (value !== null && typeof value === "object") return proxyPathMap.get(value);
}
/**
* Get the raw target of a tracking proxy, or undefined if the value is
* not a tracking proxy. Unlike unwrap(), this distinguishes "was a
* proxy" from "was already raw", which the result-untracking walk needs
* (proxies mark subtree boundaries: everything below a target is raw).
* @param value - The value to check
* @returns The raw target, or undefined if not a tracking proxy
*/
function getProxyTarget(value) {
	return proxyTargetMap.get(value);
}
/**
* Descriptor for a proxy whose target is an unfrozen shell standing in for
* frozen state. Frozen state props are non-configurable, and the shell
* doesn't have them, so they are reported configurable. An array shell
* does have its own non-configurable `length`, which the proxy may not
* report as configurable; it is reported writable instead, which matches
* the shell's own `length` and allows a different value.
*/
function shellDescriptor(target, prop) {
	const desc = Object.getOwnPropertyDescriptor(target, prop);
	if (desc === void 0) return desc;
	if (prop === "length" && Array.isArray(target)) return _objectSpread2(_objectSpread2({}, desc), {}, { writable: true });
	return _objectSpread2(_objectSpread2({}, desc), {}, { configurable: true });
}
/**
* Get the raw target object from a tracking proxy, or the value itself if not a proxy.
*
* Use this when you need identity comparison between values that may be
* tracking proxies. Since `proxy === rawObject` is always `false` in JS,
* unwrapping both sides allows correct identity checks:
*
* ```ts
* import { unwrap } from 'react-redux/signals'
*
* const selector = (state) => {
*   const current = unwrap(state.current)
*   return state.items.find(item => unwrap(item) === current)
* }
* ```
*
* `unwrap` itself registers no dependency. Safe to call on non-proxy
* values — returns them unchanged.
*
* @param value - The value to unwrap (proxy or raw)
* @returns The raw target object, or the original value if not a tracking proxy
*/
function unwrap(value) {
	if (value !== null && typeof value === "object") {
		const target = proxyTargetMap.get(value);
		if (target !== void 0) return target;
		const holder = recordingHolders.get(value);
		if (holder !== void 0) return holder.current;
		const probeTarget = getProbeTarget(value);
		if (probeTarget !== void 0) return probeTarget;
	}
	return value;
}
//#endregion
//#region src/signals/arrayMethodOverrides.ts
/**
* Non-mutating array methods that we override on the tracking proxy.
*
* The key optimization: callbacks scan elements WITHOUT per-element proxy
* creation or per-element signal registration, and elements that leave
* the array through a method (find, filter, map's `x => x`) leave as RAW
* objects with one identity dependency each on the element's path.
* `slice` also returns raw elements, under the coarse array dependency.
*
* Example: `state.items.find(i => i.id === 42)` scans 1000 items (fast),
* then returns the raw match and depends on `items.{id:42}`.
*
* **Why raw elements:** state is immutable, so any change inside an
* element replaces the element and fires its identity signal. Tracking
* individual fields of an element after it has left the array would be
* more precise but costs a proxy trap plus a signal registration per
* read — and elements handed to downstream code (Reselect result
* functions, `.filter` on the returned array) are typically read
* wholesale, thousands of reads per evaluation. The identity dependency
* can over-run the selector (a change to a field it didn't read), never
* miss an update; the result equality check keeps over-runs from
* becoming renders. Direct index access (`items[0].name`) still returns
* a tracking proxy and keeps field-level precision.
*
* **Dependency tracking for scans:**
* - Callback methods (find, filter, some, every, findIndex, ...) pass a
*   lightweight *scan recorder* proxy to the callback. It records WHICH
*   properties the callback reads (e.g. `done` in `find(x => x.done)`) and
*   forwards values from the raw element. After the scan, one *column signal*
*   per (array, property) pair is registered — e.g. `items.{*}.done`. The
*   diff fires a column signal when any element's value for that property
*   changes, or when membership changes. This keeps scans O(N) with O(props)
*   signals instead of O(N×props).
* - If the callback reads nested objects, enumerates keys, or elements are
*   primitives, we fall back to a coarse whole-array version signal (fires
*   on any descendant change — may over-fire, but the selector's `===`
*   result check bails out cheaply).
* - Non-callback methods that depend on all elements (includes, indexOf,
*   join, concat, slice, ...) always register the coarse array signal.
*
* Categories:
* - Subset operations (find, findLast, filter): return raw elements with
*   identity dependencies; slice returns raw elements under the coarse
*   array dependency
* - map: scans through the recorder; results that are elements (own or
*   from another tracked object) come back raw with identity dependencies
* - Primitive-returning (findIndex, indexOf, some, every, includes, etc.): return as-is
* - Transform operations (concat, flat): return raw values (new structures, not subsets)
* - Pass-through (forEach, reduce, flatMap): NOT overridden — callbacks need tracking
*/
/** Methods whose element dependencies come from what the callback reads. */
const CALLBACK_METHOD_LIST = [
	"find",
	"findLast",
	"filter",
	"map",
	"findIndex",
	"findLastIndex",
	"some",
	"every"
];
const OTHER_METHOD_LIST = [
	"slice",
	"indexOf",
	"lastIndexOf",
	"includes",
	"join",
	"toString",
	"toLocaleString",
	"concat",
	"flat"
];
const CALLBACK_METHODS = /* @__PURE__ */ new Set(CALLBACK_METHOD_LIST);
function unionSet(a, b) {
	const set = new Set(a);
	for (const item of b) set.add(item);
	return set;
}
const OVERRIDDEN_METHODS = /* @__PURE__ */ unionSet(CALLBACK_METHOD_LIST, OTHER_METHOD_LIST);
const FIND_METHODS = /* @__PURE__ */ new Set(["find", "findLast"]);
function isCallbackMethod(method) {
	return CALLBACK_METHODS.has(method);
}
/**
* Check if a property name is an overridden array method.
* @param prop - The property name to check
* @returns Whether the property is an overridden array method
*/
function isOverriddenArrayMethod(prop) {
	return OVERRIDDEN_METHODS.has(prop);
}
function createScanRecorder(recordsReads) {
	const holder = { current: void 0 };
	const recorder = {
		proxy: null,
		arrayProxy: void 0,
		handler: null,
		holder,
		recorded: /* @__PURE__ */ new Set(),
		fallback: false
	};
	recorder.handler = {
		get(_obj, prop) {
			const current = holder.current;
			if (typeof prop === "symbol" || !recordsReads) return current[prop];
			recorder.recorded.add(prop);
			const value = current[prop];
			if (value !== null && typeof value === "object") recorder.fallback = true;
			return value;
		},
		has(_obj, prop) {
			if (typeof prop === "string" && recordsReads) recorder.recorded.add(prop);
			return Reflect.has(holder.current, prop);
		},
		ownKeys() {
			recorder.fallback = true;
			return Reflect.ownKeys(holder.current);
		},
		getOwnPropertyDescriptor(shell, prop) {
			recorder.fallback = true;
			const desc = Object.getOwnPropertyDescriptor(holder.current, prop);
			if (desc === void 0) return desc;
			if (prop === "length" && Array.isArray(shell)) return _objectSpread2(_objectSpread2({}, desc), {}, { writable: true });
			return _objectSpread2(_objectSpread2({}, desc), {}, { configurable: true });
		},
		getPrototypeOf() {
			return Object.getPrototypeOf(holder.current);
		},
		set(_obj, prop) {
			throwStateMutationError("set", String(prop));
		},
		deleteProperty(_obj, prop) {
			throwStateMutationError("delete", String(prop));
		}
	};
	recorder.proxy = new Proxy({}, recorder.handler);
	registerRecordingHolder(recorder.proxy, holder);
	return recorder;
}
/**
* Present an element to a scan callback: objects go through the recorder
* proxy (so property reads are recorded), primitives pass through raw
* (and force coarse fallback since column tracking can't cover them).
* @param recorder - The scan recorder for this method call
* @param value - The raw element value
* @returns The value to pass to the user callback
*/
function presentElement(recorder, value) {
	if (value !== null && typeof value === "object") {
		recorder.holder.current = value;
		if (!Array.isArray(value)) return recorder.proxy;
		if (recorder.arrayProxy === void 0) {
			recorder.arrayProxy = new Proxy([], recorder.handler);
			registerRecordingHolder(recorder.arrayProxy, recorder.holder);
		}
		return recorder.arrayProxy;
	}
	recorder.fallback = true;
	return value;
}
/**
* Which structural change kinds each (method, outcome) pair depends on.
*
* Semantics per method (outcome = did the scan find a match?):
* - find/matched: first match at position i — appends can't precede it,
*   removals of earlier elements are non-matching by definition, and
*   removal of the match itself fires its element signals via prune.
*   Only inserts/reorders before the match can change the result.
* - find/missed: a new element anywhere could become the first match.
* - findLast: appends can also change the result (new last match).
* - findIndex/matched: like find/matched, but removals shift the index.
* - findLastIndex/matched: appends and removals both shift the index.
* - filter: membership of the result changes with any structural change.
* - some/true: only removal of the witness can flip true→false
*   (replacements fire remove too). Adds can't flip true.
* - some/false: a new element could flip false→true.
* - every/true: a new element could flip true→false.
* - every/false: only removal of the counterexample can flip false→true.
*
* Value changes on elements are covered separately by column signals.
* Errors in this table must err toward including a kind (over-firing).
*/
const STRUCTURE_DEPS = {
	find: {
		matched: ["insertOrReorder"],
		missed: ["append", "insertOrReorder"]
	},
	findLast: {
		matched: ["append", "insertOrReorder"],
		missed: ["append", "insertOrReorder"]
	},
	findIndex: {
		matched: ["insertOrReorder", "remove"],
		missed: ["append", "insertOrReorder"]
	},
	findLastIndex: {
		matched: [
			"append",
			"insertOrReorder",
			"remove"
		],
		missed: ["append", "insertOrReorder"]
	},
	filter: {
		matched: [
			"append",
			"insertOrReorder",
			"remove"
		],
		missed: [
			"append",
			"insertOrReorder",
			"remove"
		]
	},
	map: {
		matched: [
			"append",
			"insertOrReorder",
			"remove"
		],
		missed: [
			"append",
			"insertOrReorder",
			"remove"
		]
	},
	some: {
		matched: ["remove"],
		missed: ["append", "insertOrReorder"]
	},
	every: {
		matched: ["append", "insertOrReorder"],
		missed: ["remove"]
	}
};
/**
* After a scan completes, register the reactive dependencies it implies:
* column signals for each recorded property plus structural signals per
* the (method, outcome) matrix — or the coarse array signal when column
* tracking can't capture the callback's behavior.
* @param recorder - The scan recorder for this method call
* @param registry - Signal registry for dependency tracking
* @param parentPath - Path to the array in the state tree
* @param target - The raw frozen array
* @param method - The scan method that ran
* @param matched - Whether the scan found a match (see STRUCTURE_DEPS)
* @returns void
*/
function finalizeScanDeps(recorder, registry, parentPath, target, method, matched) {
	if (recorder.fallback || recorder.recorded.size === 0) {
		registry.getOrCreate(parentPath, target).get();
		return;
	}
	for (const prop of recorder.recorded) registry.trackColumn(parentPath, prop).get();
	const kinds = STRUCTURE_DEPS[method];
	for (const kind of matched ? kinds.matched : kinds.missed) registry.trackStructure(parentPath, kind).get();
}
/**
* Hand an element of this array to the caller: the raw value, plus an
* identity dependency on the element's path when it is an object.
* @param registry - Signal registry for dependency tracking
* @param parentPath - Path to the array in the state tree
* @param target - The raw frozen array
* @param index - Index of the element to emit
* @returns The raw element
*/
function emitElement(registry, parentPath, target, index) {
	const value = target[index];
	if (value !== null && typeof value === "object") registry.getOrCreate(getElementPathKey(registry, parentPath, index, value), value).get();
	return value;
}
/**
* Normalize a value returned from a `map` callback. A tracking proxy from
* elsewhere in the state tree (`ids.map(id => entities[id])`) comes back
* raw so the caller's downstream reads run on plain objects. Anything else
* is returned unchanged.
*
* The dependency goes on the proxy's parent container, not the element.
* Mapping a collection reads the whole container, and under immutability
* any element change replaces the container too, so the container version
* fires in exactly the cases a per-element dependency would. Per-element
* dependencies were strictly worse: when several hooks share a memoized
* collection selector, only the hook that hits the Reselect cache miss
* reads the elements, and the next time it re-runs on a cache hit it reads
* none of them — alien-signals then drops every element dependency, the
* registry releases every element signal, and the next collection change
* recreates them all.
* @param registry - Signal registry for dependency tracking
* @param value - The callback's return value
* @returns The value to place in the mapped array
*/
function emitMappedValue(registry, value) {
	if (value === null || typeof value !== "object") return value;
	const raw = getProxyTarget(value);
	if (raw === void 0) return value;
	const path = getProxyPath(value);
	if (path !== void 0 && path !== "") {
		var _registry$evaluation$;
		const dot = path.lastIndexOf(".");
		registry.getOrCreate(dot === -1 ? path : path.substring(0, dot), raw).get();
		(_registry$evaluation$ = registry.evaluation.tracker) === null || _registry$evaluation$ === void 0 || _registry$evaluation$.traversedPaths.add(path);
	}
	return raw;
}
/**
* Run an overridden array method against the raw array. Scan callbacks
* get one shared recorder proxy per call, and elements that leave the
* array (find, filter, slice, `map(x => x)`, ...) leave raw.
* @param target - The raw array
* @param m - The overridden method
* @param args - The caller's arguments
* @param deps - What the calling tier records
* @returns The method's result
*/
function runArrayMethod(target, m, args, deps) {
	if (isCallbackMethod(m)) {
		const userCallback = args[0];
		const thisArg = args[1];
		const callback = (value, index, array) => userCallback.call(thisArg, value, index, array);
		const recorder = createScanRecorder(deps.recordsReads);
		let result;
		let matched;
		if (m === "filter") {
			const matches = [];
			for (let i = 0; i < target.length; i++) if (callback(presentElement(recorder, target[i]), i, target)) matches.push(deps.element(target, i));
			result = matches;
			matched = matches.length > 0;
		} else if (m === "map") {
			const mapped = [];
			let rawMode = false;
			for (let i = 0; i < target.length; i++) {
				const element = target[i];
				if (!rawMode) {
					const out = callback(presentElement(recorder, element), i, target);
					if (out === recorder.proxy || out !== void 0 && out === recorder.arrayProxy) {
						mapped[i] = deps.element(target, i);
						continue;
					}
					if (out === null || typeof out !== "object") {
						mapped[i] = out;
						continue;
					}
					if (deps.isStateProxy(out)) {
						mapped[i] = deps.mapped(out);
						continue;
					}
					rawMode = true;
					recorder.fallback = true;
				}
				const out = callback(element, i, target);
				mapped[i] = out !== null && typeof out === "object" && deps.isStateProxy(out) ? deps.mapped(out) : out;
			}
			result = mapped;
			matched = true;
		} else if (FIND_METHODS.has(m)) {
			const isForward = m === "find";
			const step = isForward ? 1 : -1;
			const start = isForward ? 0 : target.length - 1;
			result = void 0;
			for (let i = start; i >= 0 && i < target.length; i += step) if (callback(presentElement(recorder, target[i]), i, target)) {
				result = deps.element(target, i);
				break;
			}
			matched = result !== void 0;
		} else {
			result = target[m]((value, i, arr) => callback(presentElement(recorder, value), i, arr));
			if (m === "findIndex" || m === "findLastIndex") matched = result !== -1;
			else matched = result === true;
		}
		deps.scanned(recorder, target, m, matched);
		return result;
	}
	deps.readAll(target);
	if (m === "includes" || m === "indexOf" || m === "lastIndexOf") {
		const unwrappedArgs = args.map((arg, i) => i === 0 ? unwrap(arg) : arg);
		return target[m](...unwrappedArgs);
	}
	return target[m](...args);
}
var TrackedDeps = class {
	constructor(registry, parentPath) {
		this.registry = registry;
		this.parentPath = parentPath;
		_defineProperty(this, "recordsReads", true);
	}
	element(target, index) {
		return emitElement(this.registry, this.parentPath, target, index);
	}
	mapped(value) {
		return emitMappedValue(this.registry, value);
	}
	isStateProxy(value) {
		return getProxyTarget(value) !== void 0;
	}
	scanned(recorder, target, method, matched) {
		finalizeScanDeps(recorder, this.registry, this.parentPath, target, method, matched);
	}
	readAll(target) {
		this.registry.getOrCreate(this.parentPath, target).get();
	}
};
/**
* Create an interceptor for an array method that operates on the raw frozen
* array, bypassing per-element proxy creation. Elements that leave the
* array come back raw with identity dependencies (see module comment).
*
* @param target - The raw frozen array
* @param method - The method name being intercepted
* @param registry - Signal registry for dependency tracking
* @param parentPath - Path to this array in the state tree
* @returns An interceptor function that delegates to the raw array
*/
function createArrayMethodInterceptor(target, method, registry, parentPath) {
	const deps = new TrackedDeps(registry, parentPath);
	return function intercepted(...args) {
		return runArrayMethod(target, method, args, deps);
	};
}
//#endregion
//#region src/signals/probeProxy.ts
const primitiveArrays = /* @__PURE__ */ new WeakMap();
function isRawArray(value) {
	if (process.env.NODE_ENV !== "production" || !Array.isArray(value)) return false;
	let raw = primitiveArrays.get(value);
	if (raw === void 0) {
		raw = true;
		for (let i = 0; i < value.length; i++) {
			const item = value[i];
			if (typeof item === "object" ? item !== null : typeof item === "function") {
				raw = false;
				break;
			}
		}
		primitiveArrays.set(value, raw);
	}
	return raw;
}
function newRec(run) {
	return {
		children: null,
		whole: false,
		seen: run,
		wholeSeen: 0,
		kidsSeen: 0
	};
}
function isGuardable(value) {
	return typeof value === "object" && value !== null && (Array.isArray(value) || isPlainObject(value));
}
const PROBE_NODE = /* @__PURE__ */ Symbol("probe node");
let currentRecord = null;
let currentRun = 0;
let runCounter = 0;
const ROOT_PATH = [];
function childRec(parent, key) {
	const run = currentRun;
	if (parent.wholeSeen === run) return parent;
	parent.kidsSeen = run;
	let children = parent.children;
	if (children === null) children = parent.children = /* @__PURE__ */ new Map();
	let child = children.get(key);
	if (child === void 0) {
		child = newRec(run);
		children.set(key, child);
		currentRecord.nodes++;
		currentRecord.changed = true;
	} else if (child.seen !== run) {
		child.seen = run;
		currentRecord.nodes++;
	}
	return child;
}
function setWhole(rec) {
	const run = currentRun;
	if (rec.wholeSeen === run) return;
	rec.wholeSeen = run;
	currentRecord.wholes++;
	if (!rec.whole) {
		rec.whole = true;
		currentRecord.changed = true;
	}
}
function prune(rec, run) {
	rec.whole = rec.wholeSeen === run;
	const children = rec.children;
	if (children === null) return;
	if (rec.kidsSeen !== run) {
		rec.children = null;
		return;
	}
	for (const [key, child] of children) if (child.seen === run) prune(child, run);
	else children.delete(key);
}
function samePath(a, b) {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}
const nodeCache = /* @__PURE__ */ new WeakMap();
/**
* Proxy handler for one plain object or array in the state tree. The
* handler is the node itself, so traps are prototype methods rather than
* per-proxy closures.
*
* Nested plain objects and arrays are returned as their own probe
* proxies, so the record holds the full path of every read. An array is
* recorded as a whole value: reads inside it record nothing finer, and
* any change to its reference counts as a change. Non-plain objects
* (Date, Map, class instances) are returned raw and recorded as leaves,
* and so are the values of an object enumerated earlier in the run (see
* `ownKeys`).
*
* An object reached at a second path in the same run keeps the proxy and
* the path from its first read. The second path is still recorded as a
* leaf, and state is immutable, so the object's contents can only change
* if the reference at one of those paths changes.
*
* The proxy target is an unfrozen shell so the get trap can return nested
* proxies without violating ES Proxy invariants on frozen state. The get
* trap answers `PROBE_TARGET` with the raw object, so `untrackResult` and
* `unwrap` strip probe proxies from selector results.
*/
var ProbeNode = class ProbeNode {
	constructor(target, path, parentPath, key) {
		this.target = target;
		this.path = path;
		this.parentPath = parentPath;
		this.key = key;
		_defineProperty(this, "proxy", void 0);
		_defineProperty(this, "run", 0);
		_defineProperty(this, "rec", null);
		_defineProperty(this, "enumRun", 0);
		_defineProperty(this, "lastKey", null);
		_defineProperty(this, "lastRun", 0);
		_defineProperty(this, "lastResult", void 0);
		const shell = Array.isArray(target) ? [] : Object.create(Object.getPrototypeOf(target));
		this.proxy = new Proxy(shell, this);
	}
	recFor() {
		const run = currentRun;
		if (this.run === run) return this.rec;
		const record = currentRecord;
		if (record === null) return null;
		let rec = record.root;
		for (const key of this.path) {
			if (rec.wholeSeen === run) break;
			const child = rec.kidsSeen === run ? rec.children.get(key) : void 0;
			if (child === void 0 || child.seen !== run) {
				if (rec.kidsSeen === run) rec = childRec(rec, key);
				setWhole(rec);
				break;
			}
			rec = child;
		}
		if (rec.kidsSeen !== run || Array.isArray(this.target)) setWhole(rec);
		this.run = run;
		this.rec = rec;
		return rec;
	}
	childNode(key, value, rec, cached) {
		let child = cached;
		if (child === void 0) {
			child = new ProbeNode(value, [...this.path, key], this.path, key);
			nodeCache.set(value, child);
		} else if (rec === null) return child;
		else if (child.run === currentRun) {
			childRec(rec, key);
			return child;
		} else if (child.parentPath !== this.path || child.key !== key) {
			if (child.key !== key || !samePath(child.parentPath, this.path)) {
				child.path = [...this.path, key];
				child.key = key;
			}
			child.parentPath = this.path;
		}
		if (rec !== null) {
			const childRecNode = childRec(rec, key);
			if (Array.isArray(value)) setWhole(childRecNode);
			child.run = currentRun;
			child.rec = childRecNode;
		}
		return child;
	}
	get(_shell, prop) {
		const target = this.target;
		if (typeof prop === "symbol") {
			if (prop === PROBE_TARGET) return target;
			if (prop === PROBE_NODE) return this;
			return Reflect.get(target, prop);
		}
		if (prop === this.lastKey && this.lastRun === currentRun) return this.lastResult;
		const value = target[prop];
		const rec = this.recFor();
		let result = value;
		if (typeof value === "function") {
			if (rec !== null) childRec(rec, prop);
			if (Array.isArray(target) && isOverriddenArrayMethod(prop)) {
				const method = prop;
				result = (...args) => runArrayMethod(target, method, args, probeArrayDeps);
			}
		} else if (typeof value !== "object" || value === null) {
			if (rec !== null) childRec(rec, prop);
		} else if (this.enumRun === currentRun && rec !== null) {} else if (!isGuardable(value)) {
			if (rec !== null) childRec(rec, prop);
		} else if (isRawArray(value)) {
			if (rec !== null) setWhole(childRec(rec, prop));
		} else result = this.childNode(prop, value, rec, nodeCache.get(value)).proxy;
		if (rec !== null) {
			this.lastKey = prop;
			this.lastRun = currentRun;
			this.lastResult = result;
		}
		return result;
	}
	has(_shell, prop) {
		if (typeof prop !== "symbol") {
			const rec = this.recFor();
			if (rec !== null) childRec(rec, prop);
		}
		return Reflect.has(this.target, prop);
	}
	ownKeys(_shell) {
		const rec = this.recFor();
		if (this.path === ROOT_PATH) {
			if (rec !== null) currentRecord.enumerated = true;
		} else if (rec !== null) {
			setWhole(rec);
			if (!Array.isArray(this.target)) {
				this.enumRun = currentRun;
				this.lastRun = 0;
			}
		}
		return Reflect.ownKeys(this.target);
	}
	getOwnPropertyDescriptor(_shell, prop) {
		if (typeof prop !== "symbol") {
			const rec = this.recFor();
			if (rec !== null) childRec(rec, prop);
		}
		return shellDescriptor(this.target, prop);
	}
	getPrototypeOf(_shell) {
		return Object.getPrototypeOf(this.target);
	}
	set(_shell, prop) {
		throwStateMutationError("set", String(prop));
	}
	deleteProperty(_shell, prop) {
		throwStateMutationError("delete", String(prop));
	}
	defineProperty(_shell, prop) {
		throwStateMutationError("defineProperty", String(prop));
	}
	setPrototypeOf() {
		throwStateMutationError("setPrototypeOf", "");
	}
};
/**
* Run `fn` with a fresh probe proxy over the root state, recording the
* state paths it reads. Strip the result with
* `untrackResult(result, markEscaped)` inside `fn` so probe proxies that
* appear in the result are recorded as whole-object reads.
*
* The root proxy is new on every run: a shared root would let a memoized
* selector's argument check hit and record no reads at all.
*
* Only plain-object roots may be probed: for class instances / Map /
* Set roots, method calls through the proxy would run with the proxy as
* `this` and break internal-slot access. Callers must check first.
* Passing the previous record as `prev` records into its path tree in
* place: `record.root` is the same object, and `record.changed` says
* whether the paths differ. The tree is updated even if `fn` throws, so
* a tree registered elsewhere must not be walked again after a run that
* reuses it.
* @param state - The root state object (plain object)
* @param fn - Runs the selector against the probe proxy
* @param prev - The record of this selector's previous run, if any
* @returns What `fn` returns
*/
function runProbe(state, fn, prev) {
	const run = ++runCounter;
	const reused = prev != null;
	const root = reused ? prev.root : _objectSpread2(_objectSpread2({}, newRec(run)), {}, {
		nodes: 0,
		wholes: 0
	});
	const record = {
		root,
		enumerated: false,
		escaped: false,
		changed: !reused,
		nodes: 0,
		wholes: 0
	};
	const prevRecord = currentRecord;
	const prevRun = currentRun;
	currentRecord = record;
	currentRun = run;
	let done = false;
	try {
		const rootNode = new ProbeNode(state, ROOT_PATH, null, "");
		rootNode.run = run;
		rootNode.rec = root;
		const result = fn(rootNode.proxy, record);
		if (record.nodes !== root.nodes || record.wholes !== root.wholes) record.changed = true;
		if (reused && record.changed) prune(root, run);
		root.nodes = record.nodes;
		root.wholes = record.wholes;
		done = true;
		return result;
	} finally {
		if (!done && reused) root.nodes = -1;
		currentRecord = prevRecord;
		currentRun = prevRun;
	}
}
/**
* `untrackResult` callback for probe runs: a probe proxy found in the
* result means the selector returned that object, so its whole value is
* a dependency.
* @param proxy - A proxy found in the selector's result
*/
function markEscaped(proxy) {
	const node = Reflect.get(proxy, PROBE_NODE);
	if (node === void 0) return;
	const rec = node.recFor();
	if (rec === null) return;
	if (node.path === ROOT_PATH) currentRecord.escaped = true;
	else setWhole(rec);
}
const probeArrayDeps = {
	recordsReads: false,
	element: (target, index) => target[index],
	mapped(value) {
		markEscaped(value);
		return getProbeTarget(value);
	},
	isStateProxy: (value) => getProbeTarget(value) !== void 0,
	scanned() {},
	readAll() {}
};
const ENUMERATION_FOUND = /* @__PURE__ */ Symbol("enumeration found");
let inspectionEnumerated = false;
const inspectorCache = /* @__PURE__ */ new WeakMap();
const keyedCollections = /* @__PURE__ */ new WeakMap();
function isKeyedCollection(target) {
	if (Array.isArray(target)) return false;
	let keyed = keyedCollections.get(target);
	if (keyed === void 0) {
		keyed = true;
		for (const key in target) {
			const value = target[key];
			if (typeof value !== "object" || value === null) {
				keyed = false;
				break;
			}
		}
		keyedCollections.set(target, keyed);
	}
	return keyed;
}
function createInspector(target, nested) {
	if (nested) {
		const cached = inspectorCache.get(target);
		if (cached) return cached;
	}
	const shell = Array.isArray(target) ? [] : Object.create(Object.getPrototypeOf(target));
	const proxy = new Proxy(shell, {
		get(_obj, prop) {
			if (typeof prop === "symbol") return prop === PROBE_TARGET && !nested ? target : Reflect.get(target, prop);
			const value = target[prop];
			return isGuardable(value) ? createInspector(value, true) : value;
		},
		has(_obj, prop) {
			return Reflect.has(target, prop);
		},
		ownKeys(_obj) {
			if (nested && isKeyedCollection(target)) {
				inspectionEnumerated = true;
				throw ENUMERATION_FOUND;
			}
			return Reflect.ownKeys(target);
		},
		getOwnPropertyDescriptor(_obj, prop) {
			return shellDescriptor(target, prop);
		},
		getPrototypeOf(_obj) {
			return Object.getPrototypeOf(target);
		},
		set(_obj, prop) {
			throwStateMutationError("set", String(prop));
		},
		deleteProperty(_obj, prop) {
			throwStateMutationError("delete", String(prop));
		},
		defineProperty(_obj, prop) {
			throwStateMutationError("defineProperty", String(prop));
		},
		setPrototypeOf() {
			throwStateMutationError("setPrototypeOf", "");
		}
	});
	if (nested) {
		inspectorCache.set(target, proxy);
		registerProxyTarget(proxy, target);
	}
	return proxy;
}
/**
* Run `selector` against read-only inspectors over `state` and report
* whether it enumerates the keys of a nested keyed collection, an object
* whose values are all objects (`Object.values(s.mentions)`, `for...in`,
* spread). The run stops at the first enumeration; its result is
* discarded. Array iteration does not count: the deep tier tracks array
* elements by key and length. Spreading a record with primitive fields
* does not count either.
*
* Such a selector depends on the whole collection, so it re-runs on
* every change to it in either tier, and a deep-tier re-run through
* per-entry tracking proxies costs several times a probe re-run.
*
* A selector that throws for another reason reports false; promotion
* surfaces that error through its own evaluation.
* @param state - The root state object (plain object)
* @param selector - The selector to inspect
* @returns Whether the selector enumerated a nested plain object
*/
function selectorEnumeratesCollection(state, selector) {
	inspectionEnumerated = false;
	try {
		selector(createInspector(state, false));
	} catch (_unused) {}
	const found = inspectionEnumerated;
	inspectionEnumerated = false;
	return found;
}
//#endregion
//#region src/signals/context.ts
/**
* Hook factory, which creates a `useSignalContext` hook bound to a given
* context. Mirrors stock `createReduxContextHook`, but validates that the
* context value came from a `<SignalProvider>` (registry present).
*
* @param context - Context passed to your `<SignalProvider>`.
* @returns A `useSignalContext` hook bound to the given context.
*/
function createSignalContextHook(context = ReactReduxContext) {
	return function useSignalContext() {
		const contextValue = React.useContext(context);
		if (!contextValue) throw new Error("useSignalSelector must be used within a <SignalProvider>");
		if (!("registry" in contextValue)) throw new Error("useSignalSelector must be used within a <SignalProvider>, not a regular <Provider>");
		return contextValue;
	};
}
/**
* Reads the signal context bound to the default `ReactReduxContext`.
*/
const useSignalContext = /* @__PURE__ */ createSignalContextHook();
//#endregion
//#region src/signals/trackingProxy.ts
function isIndexProp(prop) {
	const c = prop.charCodeAt(0);
	return c >= 48 && c <= 57;
}
const REPEATED_READ_WARN_THRESHOLD = 100;
const repeatedReadWarnings = /* @__PURE__ */ new WeakMap();
function warnRepeatedRead(registry, pathKey) {
	let warned = repeatedReadWarnings.get(registry);
	if (!warned) {
		warned = /* @__PURE__ */ new Set();
		repeatedReadWarnings.set(registry, warned);
	}
	if (warned.has(pathKey)) return;
	warned.add(pathKey);
	console.warn(`[react-redux] useSignalSelector: a selector read '${pathKey}' ${REPEATED_READ_WARN_THRESHOLD}+ times in a single evaluation. Reads through the tracked state proxy cost more than plain property reads — hoist the value into a local before looping.`);
}
/**
* Create an empty tracker for one selector evaluation.
* @returns A fresh LeafObjectTracker
*/
function createLeafTracker() {
	return {
		accessedObjects: /* @__PURE__ */ new Map(),
		traversedPaths: /* @__PURE__ */ new Set(),
		enumerated: /* @__PURE__ */ new Map()
	};
}
/**
* Register the dependencies an evaluation deferred: collapse or replay
* each enumerated object, then read version signals for leaf objects
* (read but never traversed — identity-only usage). Must run inside the
* same reactive computation that ran the selector, after it returned.
* @param tracker - The tracker installed for the evaluation
* @param registry - Signal registry for dependency tracking
* @returns void
*/
function finalizeDependencies(tracker, registry) {
	const collapsed = /* @__PURE__ */ new Set();
	for (const [objPath, record] of tracker.enumerated) {
		tracker.traversedPaths.add(objPath);
		if (isCompleteEnumeration(record)) collapsed.add(objPath);
	}
	const underCollapsed = (path) => {
		for (const c of collapsed) if (path.length > c.length && path.startsWith(c) && path[c.length] === ".") return true;
		return false;
	};
	for (const [objPath, record] of tracker.enumerated) {
		if (underCollapsed(objPath)) continue;
		if (collapsed.has(objPath)) {
			registry.getOrCreate(objPath, record.target).get();
			continue;
		}
		registry.getOrCreate(keysMetaPath(objPath), 0).get();
		for (let i = 0; i < record.leaves.length; i++) {
			const [pathKey, value] = record.leaves[i];
			registry.getOrCreate(pathKey, value).get();
		}
		for (let i = 0; i < record.objects.length; i++) {
			const [pathKey, value] = record.objects[i];
			registry.ensurePrefix(pathKey);
			registry.getOrCreate(pathKey, value).get();
		}
	}
	for (const [objPath, rawValue] of tracker.accessedObjects) if (objPath !== "" && !tracker.traversedPaths.has(objPath) && !underCollapsed(objPath)) registry.getOrCreate(objPath, rawValue).get();
}
function isCompleteEnumeration(record) {
	const ownKeys = Object.keys(record.target);
	for (let i = 0; i < ownKeys.length; i++) if (!record.keysRead.has(ownKeys[i])) return false;
	return true;
}
/**
* Creates a read-only tracking proxy that wraps frozen Redux state.
*
* On property access, the proxy:
* 1. Reads the corresponding path signal (establishing a reactive dependency)
* 2. Returns the actual frozen value (primitives) or a nested tracking proxy (objects/arrays)
*
* For frozen state compatibility: the proxy target is a thin unfrozen shell
* that mirrors the real state's structure. This avoids the ES Proxy invariant
* that forbids returning different values for non-configurable properties.
* The proxy reads actual values from the real frozen state object.
* Because the shell is extensible, `Object.isFrozen(proxy)` returns false
* even when the state is frozen; `unwrap` it to check the state itself.
*
* Child proxies are cached in `registry.evaluation.proxyCache`, keyed by
* target identity. The cache persists across evaluations and dispatches,
* so an unchanged subtree yields the same proxy object every time —
* selector results built from those proxies stay referentially equal. The
* root proxy is the exception: it is created fresh on every call so that
* caches keyed on the state argument cannot skip the selector body.
*
* Leaf-object and enumeration bookkeeping goes to
* `registry.evaluation.tracker`, which the caller sets for the duration
* of one evaluation.
* @param target - The frozen state object to wrap
* @param parentPath - Dot-separated path to this object in the state tree
* @param registry - Signal registry for dependency tracking
* @returns A tracking proxy wrapping the target
*/
function createTrackingProxy(target, parentPath, registry) {
	const evaluation = registry.evaluation;
	const cache = evaluation.proxyCache;
	const isRoot = parentPath === "";
	if (isRoot) evaluation.epoch++;
	else {
		const cached = cache.get(target);
		if (cached) {
			if (cached.path === parentPath || cached.epoch === evaluation.epoch) {
				cached.epoch = evaluation.epoch;
				return cached.proxy;
			}
		}
	}
	if (counters !== null) {
		if (isRoot) counters.rootProxies++;
		else counters.childProxies++;
	}
	let lastEpoch = -1;
	let lastProp;
	let lastValue;
	let repeatCount = 0;
	let enumEpoch = -1;
	let enumRecord;
	const currentEnumeration = () => enumEpoch === evaluation.epoch ? enumRecord : void 0;
	let positionEpoch = -1;
	const shell = Array.isArray(target) ? [] : Object.create(Object.getPrototypeOf(target));
	const pathKeyCache = isRoot ? evaluation.rootPathKeyCache : /* @__PURE__ */ new Map();
	function getPathKey(prop) {
		let key = pathKeyCache.get(prop);
		if (key === void 0) {
			key = joinPath(parentPath, encodePathSegment(prop));
			pathKeyCache.set(prop, key);
		}
		return key;
	}
	const proxy = new Proxy(shell, {
		get(_obj, prop, _receiver) {
			if (typeof prop === "symbol") return Reflect.get(target, prop);
			if (prop === lastProp && evaluation.epoch === lastEpoch) {
				var _currentEnumeration;
				(_currentEnumeration = currentEnumeration()) === null || _currentEnumeration === void 0 || _currentEnumeration.keysRead.add(prop);
				if (process.env.NODE_ENV !== "production") {
					if (++repeatCount === REPEATED_READ_WARN_THRESHOLD) warnRepeatedRead(registry, getPathKey(prop));
				}
				return lastValue;
			}
			const value = target[prop];
			const leafTracker = evaluation.tracker;
			if (typeof value === "function") {
				if (Array.isArray(target) && isOverriddenArrayMethod(prop)) {
					if (leafTracker) leafTracker.traversedPaths.add(parentPath);
					return createArrayMethodInterceptor(target, prop, registry, parentPath);
				}
				return value;
			}
			if (Array.isArray(target) && parentPath !== "" && isIndexProp(prop) && !isObjectOrArray(value)) {
				if (leafTracker) leafTracker.traversedPaths.add(parentPath);
				registry.getOrCreate(parentPath, target).get();
				return value;
			}
			let pathKey = getPathKey(prop);
			if (isObjectOrArray(value)) {
				if (Array.isArray(target) && isIndexProp(prop)) {
					const elementPath = getElementPathKey(registry, parentPath, prop, value);
					if (elementPath !== pathKey && positionEpoch !== evaluation.epoch) {
						positionEpoch = evaluation.epoch;
						registry.trackStructure(parentPath, "insertOrReorder").get();
						registry.trackStructure(parentPath, "remove").get();
					}
					pathKey = elementPath;
				}
				if (!Array.isArray(value) && !isPlainObject(value)) {
					if (leafTracker) {
						var _currentEnumeration2;
						leafTracker.traversedPaths.add(parentPath);
						(_currentEnumeration2 = currentEnumeration()) === null || _currentEnumeration2 === void 0 || _currentEnumeration2.keysRead.add(prop);
					}
					registry.getOrCreate(pathKey, value).get();
					return value;
				}
				const enumeration = currentEnumeration();
				if (enumeration !== void 0) {
					if (!enumeration.keysRead.has(prop)) {
						enumeration.keysRead.add(prop);
						enumeration.objects.push([pathKey, value]);
					}
					return value;
				}
				const childProxy = createTrackingProxy(value, pathKey, registry);
				registry.ensurePrefix(pathKey);
				if (leafTracker) {
					leafTracker.traversedPaths.add(parentPath);
					leafTracker.accessedObjects.set(pathKey, value);
				}
				return childProxy;
			}
			if (leafTracker) {
				const enumeration = currentEnumeration();
				if (enumeration !== void 0) {
					if (!enumeration.keysRead.has(prop)) {
						enumeration.keysRead.add(prop);
						enumeration.leaves.push([pathKey, value]);
					}
					lastEpoch = evaluation.epoch;
					lastProp = prop;
					lastValue = value;
					repeatCount = 0;
					return value;
				}
				leafTracker.traversedPaths.add(parentPath);
			}
			registry.getOrCreate(pathKey, value).get();
			lastEpoch = evaluation.epoch;
			lastProp = prop;
			lastValue = value;
			repeatCount = 0;
			return value;
		},
		ownKeys(_obj) {
			const leafTracker = evaluation.tracker;
			if (leafTracker && !isRoot && !Array.isArray(target)) {
				let record = leafTracker.enumerated.get(parentPath);
				if (record === void 0) {
					record = {
						target,
						keysRead: /* @__PURE__ */ new Set(),
						leaves: [],
						objects: []
					};
					leafTracker.enumerated.set(parentPath, record);
				}
				enumRecord = record;
				enumEpoch = evaluation.epoch;
			} else registry.getOrCreate(keysMetaPath(parentPath), 0).get();
			return Reflect.ownKeys(target);
		},
		has(_obj, prop) {
			if (typeof prop === "symbol") return Reflect.has(target, prop);
			if (Array.isArray(target) && isIndexProp(prop)) {
				registry.getOrCreate(joinPath(parentPath, "length"), target.length).get();
				return Reflect.has(target, prop);
			}
			const pathKey = getPathKey(prop);
			const value = target[prop];
			registry.getOrCreate(pathKey, value).get();
			if (value === void 0) registry.getOrCreate(keysMetaPath(parentPath), 0).get();
			return Reflect.has(target, prop);
		},
		getOwnPropertyDescriptor(_obj, prop) {
			return shellDescriptor(target, prop);
		},
		getPrototypeOf(_obj) {
			return Object.getPrototypeOf(target);
		},
		set(_obj, prop) {
			throwStateMutationError("set", String(prop));
		},
		deleteProperty(_obj, prop) {
			throwStateMutationError("delete", String(prop));
		},
		defineProperty(_obj, prop) {
			throwStateMutationError("defineProperty", String(prop));
		},
		setPrototypeOf() {
			throwStateMutationError("setPrototypeOf", "");
		}
	});
	if (!isRoot) cache.set(target, {
		proxy,
		path: parentPath,
		epoch: evaluation.epoch
	});
	registerTrackingProxy(proxy, target, parentPath);
	return proxy;
}
//#endregion
//#region src/signals/untrack.ts
const strippedProxies = /* @__PURE__ */ new WeakMap();
function recordStripped(container, proxy) {
	const list = strippedProxies.get(container);
	if (list) list.push(proxy);
	else strippedProxies.set(container, [proxy]);
}
/**
* Strip tracking proxies from a selector result so components, effects,
* DevTools, and dispatch payloads only ever see raw (frozen) state.
*
* proxy-memoize style: walk the result, swap every tracking proxy for its
* raw target in place, stop descending at each proxy (everything below a
* raw target is raw).
*
* Derived containers built by the selector are mutated IN PLACE (proxy
* values swapped for raw targets), preserving container identity across
* evaluations — a memoized (reselect-cached) array keeps its identity.
* Re-untracking it changes nothing but replays the proxies stripped from
* it earlier, so `onProxy` sees the same state objects on a cache hit.
*
* `onProxy` is called for every proxy that is stripped. The tracked path
* uses it to depend on the identity of each state object that leaves the
* selector, since the component holds that whole object.
*/
function untrackResult(result, onProxy) {
	return untrackRecursive(result, null, onProxy);
}
function untrackRecursive(value, seen, onProxy) {
	if (value === null || typeof value !== "object") return value;
	const target = getProxyTarget(value);
	if (target !== void 0) {
		onProxy === null || onProxy === void 0 || onProxy(value);
		return target;
	}
	if (Object.isFrozen(value)) return value;
	const probeTarget = getProbeTarget(value);
	if (probeTarget !== void 0) {
		onProxy === null || onProxy === void 0 || onProxy(value);
		return probeTarget;
	}
	if (seen === null) seen = /* @__PURE__ */ new WeakSet();
	else if (seen.has(value)) return value;
	seen.add(value);
	if (onProxy) {
		const replay = strippedProxies.get(value);
		if (replay) for (let i = 0; i < replay.length; i++) onProxy(replay[i]);
	}
	if (Array.isArray(value)) {
		for (let i = 0; i < value.length; i++) {
			const v = value[i];
			const u = untrackRecursive(v, seen, onProxy);
			if (u !== v) {
				value[i] = u;
				recordStripped(value, v);
			}
		}
		return value;
	}
	if (value instanceof Map) {
		for (const [k, v] of value) {
			const u = untrackRecursive(v, seen, onProxy);
			if (u !== v) {
				value.set(k, u);
				recordStripped(value, v);
			}
		}
		return value;
	}
	if (value instanceof Set) {
		let replacements = null;
		for (const v of value) {
			var _replacements;
			const u = untrackRecursive(v, seen, onProxy);
			if (u !== v) ((_replacements = replacements) !== null && _replacements !== void 0 ? _replacements : replacements = []).push([v, u]);
		}
		if (replacements) for (const [v, u] of replacements) {
			value.delete(v);
			value.add(u);
			recordStripped(value, v);
		}
		return value;
	}
	const record = value;
	for (const k of Object.keys(record)) {
		const v = record[k];
		const u = untrackRecursive(v, seen, onProxy);
		if (u !== v) {
			record[k] = u;
			recordStripped(record, v);
		}
	}
	return value;
}
//#endregion
//#region src/signals/useSignalSelector.ts
const refEquality = Object.is;
const SELECTOR_THREW = /* @__PURE__ */ Symbol("selector threw");
const DEFAULT_PROMOTION = /* @__PURE__ */ createPromotionPolicy();
/**
* A React hook that selects state from a Redux store using signal-based
* dependency tracking. A store update re-runs only the selectors that read
* a changed path, and the component re-renders only when the selected
* value changes.
*
* Must be used within a <SignalProvider>.
* @param selector - Function that extracts a value from the store state
* @param equalityFnOrOptions - Equality function, or an options object
*   with `equalityFn` and `devModeChecks` (same shape as stock
*   `useSelector`)
* @param useBoundSignalContext - Internal: the context hook to read the
*   signal context from. Bound by `createSignalSelectorHook`.
* @returns The selected value
*/
const useSignalSelectorImpl = (selector, equalityFnOrOptions = {}, useBoundSignalContext = useSignalContext) => {
	const { equalityFn = refEquality, devModeChecks = {} } = typeof equalityFnOrOptions === "function" ? {
		equalityFn: equalityFnOrOptions,
		devModeChecks: {}
	} : equalityFnOrOptions;
	if (process.env.NODE_ENV !== "production") {
		if (!selector) throw new Error(`You must pass a selector to useSignalSelector`);
		if (typeof selector !== "function") throw new Error(`You must pass a function as a selector to useSignalSelector`);
		if (typeof equalityFn !== "function") throw new Error(`You must pass a function as an equality function to useSignalSelector`);
	}
	const reduxContext = useBoundSignalContext();
	const { store, registry } = reduxContext;
	const equalityFnRef = React.useRef(equalityFn);
	equalityFnRef.current = equalityFn;
	const devModeChecksRef = React.useRef(devModeChecks);
	devModeChecksRef.current = devModeChecks;
	const contextRef = React.useRef(reduxContext);
	contextRef.current = reduxContext;
	const bridge = React.useMemo(() => {
		var _reduxContext$promoti;
		let currentSelector = selector;
		let currentResult;
		let hasResult = false;
		let notifyReact = null;
		let suppressNotify = false;
		let pendingError = null;
		let built = false;
		let disposeEffect = null;
		let coarseSub = null;
		let probePaths = {
			children: null,
			whole: false
		};
		let probeRecord = null;
		let pathsChanged = false;
		let ungateable = false;
		let probedState = null;
		let lastSnapshotState = null;
		let lastServerState = null;
		let serverResult;
		const promotion = (_reduxContext$promoti = reduxContext.promotion) !== null && _reduxContext$promoti !== void 0 ? _reduxContext$promoti : DEFAULT_PROMOTION;
		let unchangedHits = 0;
		let stayCoarse = false;
		const adopt = (value) => {
			if (hasResult && equalityFnRef.current(currentResult, value)) return false;
			currentResult = value;
			hasResult = true;
			return true;
		};
		const selectorVersionSignal = signal(0);
		const recomputeInPlace = () => {
			suppressNotify = true;
			try {
				selectorVersionSignal.set(selectorVersionSignal.get() + 1);
				const value = selectorComputed.get();
				if (pendingError === null) adopt(value);
			} finally {
				suppressNotify = false;
			}
		};
		const setSelector = (nextSelector) => {
			currentSelector = nextSelector;
			if (built) {
				recomputeInPlace();
				if (pendingError !== null) throw pendingError;
				return;
			}
			const state = store.getState();
			if (isPlainObject(state)) {
				const prevUngateable = ungateable;
				probe(state);
				if (ungateable !== prevUngateable || pathsChanged) reregisterCoarse();
			} else {
				ungateable = true;
				lastSnapshotState = null;
			}
		};
		let firstRun = true;
		const runDevModeChecks = (selected, proxy, rawState) => {
			const { stabilityCheck = "once", identityFunctionCheck = "once" } = contextRef.current;
			const finalChecks = _objectSpread2({
				stabilityCheck,
				identityFunctionCheck
			}, devModeChecksRef.current);
			if (finalChecks.stabilityCheck === "always" || finalChecks.stabilityCheck === "once" && firstRun) {
				const toCompare = currentSelector(proxy);
				if (!equalityFnRef.current(selected, toCompare)) {
					let stack = void 0;
					try {
						throw new Error();
					} catch (e) {
						stack = e.stack;
					}
					console.warn("Selector " + (currentSelector.name || "unknown") + " returned a different result when called with the same parameters. This can lead to unnecessary rerenders.\nSelectors that return a new reference (such as an object or an array) should be memoized: https://redux.js.org/usage/deriving-data-selectors#optimizing-selectors-with-memoization", {
						state: rawState,
						selected,
						selected2: toCompare,
						stack
					});
				}
			}
			if (finalChecks.identityFunctionCheck === "always" || finalChecks.identityFunctionCheck === "once" && firstRun) {
				if (selected === proxy) {
					let stack = void 0;
					try {
						throw new Error();
					} catch (e) {
						stack = e.stack;
					}
					console.warn("Selector " + (currentSelector.name || "unknown") + " returned the root state when called. With useSignalSelector this component will NEVER re-render, because signal dependencies are only created for the specific paths a selector reads — and this selector read none.\nSelect the smallest values your component needs instead of the entire state object.", { stack });
				}
			}
			firstRun = false;
		};
		const selectorComputed = computed(() => {
			selectorVersionSignal.get();
			pendingError = null;
			const outerTracker = registry.evaluation.tracker;
			try {
				const state = store.getState();
				lastSnapshotState = state;
				if (counters !== null) counters.trackedEvals++;
				const leafTracker = createLeafTracker();
				registry.evaluation.tracker = leafTracker;
				const proxy = createTrackingProxy(state, "", registry);
				const result = currentSelector(proxy);
				if (process.env.NODE_ENV !== "production") runDevModeChecks(result, proxy, state);
				finalizeDependencies(leafTracker, registry);
				return untrackResult(result, (p) => {
					const path = getProxyPath(p);
					if (path !== void 0 && (path !== "" || p === result)) registry.getOrCreate(path, p).get();
				});
			} catch (e) {
				pendingError = e;
				return SELECTOR_THREW;
			} finally {
				registry.evaluation.tracker = outerTracker;
			}
		});
		const attachEffect = () => {
			let isFirst = true;
			disposeEffect = effect(() => {
				const newValue = selectorComputed.get();
				if (pendingError !== null) {
					isFirst = false;
					if (!suppressNotify) notifyReact === null || notifyReact === void 0 || notifyReact();
					return;
				}
				if (isFirst) {
					isFirst = false;
					return;
				}
				if (suppressNotify) {
					adopt(newValue);
					return;
				}
				if (adopt(newValue)) notifyReact === null || notifyReact === void 0 || notifyReact();
			});
		};
		const probe = (state) => {
			if (counters !== null) counters.probeEvals++;
			const { value, record } = runProbe(state, (proxy, record) => {
				const selected = currentSelector(proxy);
				if (process.env.NODE_ENV !== "production") runDevModeChecks(selected, proxy, state);
				return {
					value: untrackResult(selected, markEscaped),
					record
				};
			}, probeRecord);
			const changed = adopt(value);
			probeRecord = record;
			pathsChanged = record.changed;
			probePaths = record.root;
			ungateable = record.root.children === null || record.root.whole || record.enumerated || record.escaped;
			probedState = state;
			lastSnapshotState = state;
			return changed;
		};
		const reregisterCoarse = () => {
			if (coarseSub === null) return;
			registry.segmentIndex.unregister(coarseSub);
			coarseSub = {
				paths: ungateable ? null : probePaths,
				onCoarseHit
			};
			registry.segmentIndex.register(coarseSub);
		};
		const rerunCoarse = (state) => {
			const prevUngateable = ungateable;
			let changed;
			try {
				changed = probe(state);
			} catch (_unused) {
				lastSnapshotState = null;
				notifyReact === null || notifyReact === void 0 || notifyReact();
				return "threw";
			}
			if (ungateable !== prevUngateable || pathsChanged) reregisterCoarse();
			if (changed) {
				notifyReact === null || notifyReact === void 0 || notifyReact();
				return "changed";
			}
			return "unchanged";
		};
		const onCoarseHit = () => {
			if (built || notifyReact === null) return;
			if (counters !== null) counters.coarseHits++;
			const state = store.getState();
			if (promotion.promoteAfter === 0 || !isPlainObject(state)) {
				promote(false);
				return;
			}
			const counted = !stayCoarse && unchangedHits >= promotion.promoteAfter;
			const ready = counted && promotion.promotedThisDispatch < promotion.promoteCap;
			if (counters !== null) {
				counters.coarseReruns++;
				if (counted && !ready) counters.promotionsCapped++;
			}
			const outcome = rerunCoarse(state);
			if (outcome === "threw") return;
			if (ready && selectorEnumeratesCollection(state, currentSelector)) {
				stayCoarse = true;
				if (counters !== null) counters.keptCoarse++;
				return;
			}
			if (ready) {
				promotion.promotedThisDispatch++;
				promote(true);
			} else if (outcome === "unchanged") unchangedHits++;
		};
		const promote = (afterProbe) => {
			if (coarseSub !== null) {
				registry.segmentIndex.unregister(coarseSub);
				coarseSub = null;
			}
			built = true;
			if (counters !== null) counters.promotions++;
			attachEffect();
			const newValue = selectorComputed.get();
			if (pendingError !== null) {
				notifyReact === null || notifyReact === void 0 || notifyReact();
				return;
			}
			if (afterProbe) return;
			if (hasResult && typeof newValue === "object" && newValue !== null && !equalityFnRef.current(currentResult, newValue) && probeResultUnchanged()) return;
			if (adopt(newValue)) notifyReact === null || notifyReact === void 0 || notifyReact();
		};
		const probeResultUnchanged = () => {
			const state = store.getState();
			if (!isPlainObject(state)) return false;
			try {
				return equalityFnRef.current(currentResult, runUnregistered(state));
			} catch (_unused2) {
				return false;
			}
		};
		const runUnregistered = (state) => isPlainObject(state) ? runProbe(state, (proxy) => untrackResult(currentSelector(proxy))) : untrackResult(currentSelector(state));
		const initialState = store.getState();
		if (isPlainObject(initialState)) probe(initialState);
		else ungateable = true;
		const getSnapshot = () => {
			if (built && pendingError !== null) {
				pendingError = null;
				recomputeInPlace();
				if (pendingError !== null) throw pendingError;
			}
			const state = store.getState();
			if (state !== lastSnapshotState) {
				lastSnapshotState = state;
				if (counters !== null) counters.rawEvals++;
				adopt(runUnregistered(state));
			}
			return currentResult;
		};
		return {
			subscribe(onStoreChange) {
				notifyReact = onStoreChange;
				if (counters !== null) counters.hooksMounted++;
				if (!built) {
					const state = store.getState();
					if (state !== probedState) {
						if (isPlainObject(state)) try {
							probe(state);
						} catch (_unused3) {
							built = true;
							recomputeInPlace();
						}
						else {
							built = true;
							recomputeInPlace();
						}
					}
					if (!built) {
						if (ungateable) {
							built = true;
							const value = selectorComputed.get();
							if (pendingError === null) adopt(value);
						} else {
							coarseSub = {
								paths: probePaths,
								onCoarseHit
							};
							registry.segmentIndex.register(coarseSub);
						}
					}
				}
				if (built && disposeEffect === null) attachEffect();
				return () => {
					notifyReact = null;
					if (counters !== null) counters.hooksUnmounted++;
					if (coarseSub !== null) {
						registry.segmentIndex.unregister(coarseSub);
						coarseSub = null;
					}
					if (disposeEffect !== null) {
						disposeEffect();
						disposeEffect = null;
					}
				};
			},
			getSnapshot,
			getServerSnapshot() {
				const { getServerState } = contextRef.current;
				if (getServerState === void 0) return getSnapshot();
				const state = getServerState();
				if (state !== lastServerState) {
					lastServerState = state;
					serverResult = runUnregistered(state);
				}
				return serverResult;
			},
			getSelector: () => currentSelector,
			setSelector
		};
	}, [store, registry]);
	if (bridge.getSelector() !== selector) bridge.setSelector(selector);
	const getSnapshot = React.useMemo(() => () => bridge.getSnapshot(), [bridge, selector]);
	const selectedState = React.useSyncExternalStore(bridge.subscribe, getSnapshot, bridge.getServerSnapshot);
	React.useDebugValue(selectedState);
	return selectedState;
};
/**
* Hook factory, which creates a `useSignalSelector` hook bound to a given
* context. Mirrors stock `createSelectorHook`.
*
* The context must be provided by a `<SignalProvider context={...}>` —
* the returned hook validates that the context value carries the signal
* registry.
*
* @param context - Context passed to your `<SignalProvider>`.
* @returns A `useSignalSelector` hook bound to the given context.
*/
function createSignalSelectorHook(context = ReactReduxContext) {
	const useBoundSignalContext = context === ReactReduxContext ? useSignalContext : createSignalContextHook(context);
	const useSignalSelectorBound = (selector, equalityFnOrOptions = {}) => useSignalSelectorImpl(selector, equalityFnOrOptions, useBoundSignalContext);
	const boundHook = Object.assign(useSignalSelectorBound, { withTypes: () => boundHook });
	return boundHook;
}
const useSignalSelector = /* @__PURE__ */ createSignalSelectorHook();
//#endregion
//#region src/hooks/useReduxContext.ts
/**
* Hook factory, which creates a `useReduxContext` hook bound to a given context. This is a low-level
* hook that you should usually not need to call directly.
*
* @param {React.Context} [context=ReactReduxContext] Context passed to your `<Provider>`.
* @returns {Function} A `useReduxContext` hook bound to the specified context.
*/
function createReduxContextHook(context = ReactReduxContext) {
	return function useReduxContext() {
		const contextValue = React.useContext(context);
		if (process.env.NODE_ENV !== "production" && !contextValue) throw new Error("could not find react-redux context value; please ensure the component is wrapped in a <Provider>");
		return contextValue;
	};
}
/**
* A hook to access the value of the `ReactReduxContext`. This is a low-level
* hook that you should usually not need to call directly.
*
* @returns {any} the value of the `ReactReduxContext`
*
* @example
*
* import React from 'react'
* import { useReduxContext } from 'react-redux'
*
* export const CounterComponent = () => {
*   const { store } = useReduxContext()
*   return <div>{store.getState()}</div>
* }
*/
const useReduxContext = /*#__PURE__*/ createReduxContextHook();
//#endregion
//#region src/hooks/useStore.ts
/**
* Hook factory, which creates a `useStore` hook bound to a given context.
*
* @param {React.Context} [context=ReactReduxContext] Context passed to your `<Provider>`.
* @returns {Function} A `useStore` hook bound to the specified context.
*/
function createStoreHook(context = ReactReduxContext) {
	const useReduxContext$1 = context === ReactReduxContext ? useReduxContext : createReduxContextHook(context);
	const useStore = () => {
		const { store } = useReduxContext$1();
		return store;
	};
	Object.assign(useStore, { withTypes: () => useStore });
	return useStore;
}
/**
* A hook to access the redux store.
*
* @returns {any} the redux store
*
* @example
*
* import React from 'react'
* import { useStore } from 'react-redux'
*
* export const ExampleComponent = () => {
*   const store = useStore()
*   return <div>{store.getState()}</div>
* }
*/
const useStore = /*#__PURE__*/ createStoreHook();
//#endregion
//#region src/hooks/useDispatch.ts
/**
* Hook factory, which creates a `useDispatch` hook bound to a given context.
*
* @param {React.Context} [context=ReactReduxContext] Context passed to your `<Provider>`.
* @returns {Function} A `useDispatch` hook bound to the specified context.
*/
function createDispatchHook(context = ReactReduxContext) {
	const useStore$1 = context === ReactReduxContext ? useStore : createStoreHook(context);
	const useDispatch = () => {
		return useStore$1().dispatch;
	};
	Object.assign(useDispatch, { withTypes: () => useDispatch });
	return useDispatch;
}
/**
* A hook to access the redux `dispatch` function.
*
* @returns {any|function} redux store's `dispatch` function
*
* @example
*
* import React, { useCallback } from 'react'
* import { useDispatch } from 'react-redux'
*
* export const CounterComponent = ({ value }) => {
*   const dispatch = useDispatch()
*   const increaseCounter = useCallback(() => dispatch({ type: 'increase-counter' }), [])
*   return (
*     <div>
*       <span>{value}</span>
*       <button onClick={increaseCounter}>Increase counter</button>
*     </div>
*   )
* }
*/
const useDispatch = /*#__PURE__*/ createDispatchHook();
//#endregion
//#region src/exports.ts
/**
* @deprecated As of React 18, batching is enabled by default for ReactDOM and React Native.
* This is now a no-op that immediately runs the callback.
*/
const batch = defaultNoopBatch;
//#endregion
export { SignalProvider as Provider, SignalProvider, ReactReduxContext, batch, connect, createDispatchHook, createSignalSelectorHook as createSelectorHook, createSignalSelectorHook, createStoreHook, legacy_connect, shallowEqual, unwrap, useDispatch, useSignalSelector as useSelector, useSignalSelector, useStore };

//# sourceMappingURL=react-redux-signals.legacy-esm.js.map