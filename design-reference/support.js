/*
 * design-reference/support.js
 *
 * Claude Design(dc)으로 뽑은 시안 HTML을 로컬 브라우저에서 그대로 열어 보기 위한
 * 최소 런타임이다. 시안 파일들이 <script src="./support.js">로 이미 이 이름을
 * 부르고 있으므로, 시안 HTML은 한 글자도 고치지 않는다.
 *
 * ⚠️ 이것은 Claude Design 원본 런타임이 아니라 재현본이다.
 *    src/ 아래 제품 코드와 무관하며, 시안을 보고 재는 용도로만 쓴다.
 *
 * 재현 대상은 post-login-home.html 을 전수 조사해 얻은 다음이 전부다.
 *   요소  <x-dc>  <helmet>  <sc-if value="{{ cond }}">
 *   속성  onClick  style-hover  style-focus  hint-placeholder-val
 *   보간  {{ 식별자 }} — 텍스트 노드와 속성값 부분문자열 양쪽
 *   논리  <script type="text/x-dc"> 안의 `class Component extends DCLogic`
 *
 * <sc-if>를 껍데기째 벗기는 근거:
 *   post-login-home.html 의 <sc-if> 27개가 **모두 flex 컨테이너의 자식**이고
 *   **자식 요소를 정확히 1개씩** 가진다. 껍데기를 남기면 gap·flex-direction이
 *   한 겹 어긋나므로, 원본 런타임도 벗기는 것 외에 다른 동작일 수 없다.
 *   (자식이 1개이므로 display:contents 와 결과가 같다.)
 */
(function () {
  "use strict";

  var DC_ATTRS = ["hint-placeholder-val"]; // 편집기 메타데이터. 렌더에 쓰지 않는다.

  /** 시안 논리가 상속하는 기반 클래스. 원본과 같은 이름·같은 표면만 맞춘다. */
  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = {};
    for (var k in this.state) next[k] = this.state[k];
    for (var j in patch) next[j] = patch[j];
    this.state = next;
    if (this.__rerender) this.__rerender();
  };
  DCLogic.prototype.renderVals = function () {
    return {};
  };
  window.DCLogic = DCLogic;

  /** {{ 식별자 }} 를 값으로 바꾼다. true/false 는 리터럴로 둔다. */
  function interpolate(text, vals) {
    return text.replace(/\{\{\s*([A-Za-z_$][\w$]*)\s*\}\}/g, function (whole, key) {
      if (key === "true") return "true";
      if (key === "false") return "false";
      var v = vals[key];
      return v === undefined || v === null ? "" : String(v);
    });
  }

  /** 값 하나를 그대로 꺼낸다 (sc-if 조건·onClick 처럼 문자열이 아닌 것). */
  function resolve(expr, vals) {
    var m = /^\s*\{\{\s*([A-Za-z_$][\w$]*)\s*\}\}\s*$/.exec(expr || "");
    if (!m) return expr;
    if (m[1] === "true") return true;
    if (m[1] === "false") return false;
    return vals[m[1]];
  }

  /** 마우스·키보드 상태 스타일. 기준값 측정에는 영향이 없지만 눌러 보려면 필요하다. */
  function wireStateStyles(el) {
    var base = el.getAttribute("style") || "";
    var hover = el.getAttribute("style-hover");
    var focus = el.getAttribute("style-focus");
    if (!hover && !focus) return;
    el.removeAttribute("style-hover");
    el.removeAttribute("style-focus");
    var on = function (extra) {
      return function () {
        el.setAttribute("style", base + ";" + extra);
      };
    };
    var off = function () {
      el.setAttribute("style", base);
    };
    if (hover) {
      el.addEventListener("mouseenter", on(hover));
      el.addEventListener("mouseleave", off);
    }
    if (focus) {
      el.addEventListener("focus", on(focus));
      el.addEventListener("blur", off);
    }
  }

  /** 트리를 훑으며 보간하고 sc-if 를 처리한다. */
  function render(node, vals) {
    // 텍스트 노드
    if (node.nodeType === 3) {
      if (node.nodeValue.indexOf("{{") !== -1) {
        node.nodeValue = interpolate(node.nodeValue, vals);
      }
      return;
    }
    if (node.nodeType !== 1) return;

    // 자식을 먼저 처리한다 (sc-if 가 자기 자신을 교체하므로 사본으로 돈다)
    var kids = Array.prototype.slice.call(node.childNodes);
    for (var i = 0; i < kids.length; i++) render(kids[i], vals);

    if (node.tagName.toLowerCase() === "sc-if") {
      var cond = resolve(node.getAttribute("value"), vals);
      var parent = node.parentNode;
      if (cond) {
        // 껍데기를 벗기고 자식을 제자리에 올린다
        while (node.firstChild) parent.insertBefore(node.firstChild, node);
      }
      parent.removeChild(node);
      return;
    }

    // 속성 보간
    var names = node.getAttributeNames();
    for (var a = 0; a < names.length; a++) {
      var name = names[a];
      var raw = node.getAttribute(name);

      if (DC_ATTRS.indexOf(name) !== -1) {
        node.removeAttribute(name);
        continue;
      }

      // onClick → 파서가 onclick 으로 낮춘다. 인라인 핸들러는 던지므로 걷어내고 다시 건다.
      if (name === "onclick") {
        var fn = resolve(raw, vals);
        node.removeAttribute("onclick");
        if (typeof fn === "function") node.addEventListener("click", fn);
        continue;
      }

      if (raw && raw.indexOf("{{") !== -1) {
        node.setAttribute(name, interpolate(raw, vals));
      }
    }

    wireStateStyles(node);
  }

  function boot() {
    var root = document.querySelector("x-dc");
    var logicTag = document.querySelector('script[type="text/x-dc"]');
    if (!root) return;

    // dc 요소 기본값. sc-if 는 아래에서 벗겨내므로 남을 일이 없지만 안전판으로 둔다.
    var css = document.createElement("style");
    css.textContent = "x-dc{display:block}helmet{display:none}sc-if{display:contents}";
    document.head.appendChild(css);

    // <helmet> 안의 style·link·meta 를 head 로 올린다
    var helmet = root.querySelector("helmet");
    if (helmet) {
      while (helmet.firstChild) document.head.appendChild(helmet.firstChild);
      helmet.parentNode.removeChild(helmet);
    }

    // 손대지 않은 원본을 본으로 남긴다 — 상태가 바뀌면 여기서 다시 그린다
    var template = root.cloneNode(true);

    var instance;
    if (logicTag) {
      var props = {};
      try {
        var spec = JSON.parse(logicTag.dataset.props || "{}");
        for (var k in spec) props[k] = spec[k].default;
      } catch (e) {
        console.warn("[support.js] data-props 를 읽지 못했다:", e);
      }
      try {
        // 시안 논리는 `class Component extends DCLogic` 한 덩어리다
        var Component = new Function("DCLogic", logicTag.textContent + "\nreturn Component;")(DCLogic);
        instance = new Component(props);
        instance.props = props;
      } catch (e2) {
        console.error("[support.js] 시안 논리를 실행하지 못했다:", e2);
      }
    }

    var draw = function () {
      var vals = instance ? instance.renderVals() : {};
      var fresh = template.cloneNode(true);
      render(fresh, vals);
      root.parentNode.replaceChild(fresh, root);
      root = fresh;
    };
    if (instance) instance.__rerender = draw;
    draw();

    // 재는 쪽에서 상태를 직접 몰 수 있게 열어 둔다 (결정문 11절 — 전환을 끄고 잰다)
    window.__dc = {
      instance: instance,
      set: function (patch) {
        instance.setState(patch);
      },
      state: function () {
        return instance.state;
      },
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
