import {
  Canvas,
  Circle,
  FabricImage,
  PencilBrush,
  Rect,
  Textbox,
  Triangle,
  type FabricObject,
} from "fabric";
import { fitCardNewsEditorSize } from "./card-news-editor-size";
import { cropRect } from "./card-news-crop";
import type {
  CardNewsEditorController,
  CardNewsEditorOpenInput,
  CardNewsEditorSaveInput,
} from "./types";

const EDITOR_MAXIMUM_SIDE = 1_600;
const MAXIMUM_ADDED_IMAGE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAPLESTORY_FONT_FAMILY = "PromHub Maplestory Light";
const MAPLESTORY_FONT_URL = "/api/content-studio/font/maplestory-light";

type EditorDependencies = {
  save(input: CardNewsEditorSaveInput): Promise<void>;
};

type TextTone = "light" | "dark";
type FontChoice = "maplestory" | "system" | "malgun" | "serif" | "mono";

const FONT_FAMILIES: Record<FontChoice, string> = {
  maplestory: MAPLESTORY_FONT_FAMILY,
  system: "system-ui, sans-serif",
  malgun: '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif',
  serif: '"Batang", "AppleMyungjo", serif',
  mono: "monospace",
};

const TEXT_TONES: Record<TextTone, { fill: string; backgroundColor: string }> = {
  light: { fill: "rgba(255, 255, 255, 1)", backgroundColor: "transparent" },
  dark: { fill: "rgba(37, 32, 74, 1)", backgroundColor: "transparent" },
};

function requiredElement<T extends Element>(root: HTMLElement, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`카드뉴스 편집기 요소를 찾지 못했습니다: ${selector}`);
  return element;
}

function toneOf(text: Textbox): TextTone {
  return text.fill === TEXT_TONES.dark.fill ? "dark" : "light";
}

function fontChoiceOf(text: Textbox): FontChoice {
  const choice = Object.entries(FONT_FAMILIES).find(([, family]) => family === text.fontFamily)?.[0];
  return (choice as FontChoice | undefined) ?? "system";
}

function cssColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

let fontLoading: Promise<boolean> | undefined;

function loadEditorFont(): Promise<boolean> {
  if (fontLoading) return fontLoading;
  fontLoading = (async () => {
    if (!("FontFace" in window) || !document.fonts) return false;
    try {
      const face = new FontFace(MAPLESTORY_FONT_FAMILY, `url("${MAPLESTORY_FONT_URL}")`, {
        style: "normal",
        weight: "300",
      });
      const loaded = await face.load();
      document.fonts.add(loaded);
      return true;
    } catch {
      return false;
    }
  })();
  void fontLoading.then((loaded) => {
    if (!loaded) fontLoading = undefined;
  });
  return fontLoading;
}

export function createFabricCardNewsEditor(
  root: HTMLElement,
  dependencies: EditorDependencies,
): CardNewsEditorController {
  const canvasElement = requiredElement<HTMLCanvasElement>(root, "[data-card-editor-canvas]");
  const stage = requiredElement<HTMLElement>(root, ".card-editor__stage");
  const title = requiredElement<HTMLElement>(root, ".card-editor__title");
  const textInput = requiredElement<HTMLInputElement>(root, "[data-card-editor-text]");
  const fontSelect = requiredElement<HTMLSelectElement>(root, "[data-card-editor-font]");
  const sizeInput = requiredElement<HTMLInputElement>(root, "[data-card-editor-size]");
  const toneSelect = requiredElement<HTMLSelectElement>(root, "[data-card-editor-tone]");
  const alignSelect = requiredElement<HTMLSelectElement>(root, "[data-card-editor-align]");
  const fileInput = requiredElement<HTMLInputElement>(root, "[data-card-editor-file]");
  const brushSizeInput = requiredElement<HTMLInputElement>(root, "[data-card-editor-brush-size]");
  const guideSelect = requiredElement<HTMLSelectElement>(root, "[data-card-editor-guide]");
  const drawButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="toggle-draw"]');
  const removeButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="remove-object"]');
  const layerBackButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="layer-back"]');
  const layerFrontButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="layer-front"]');
  const duplicateButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="duplicate"]');
  const saveButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="save"]');
  const status = requiredElement<HTMLElement>(root, ".card-editor__status");

  let canvas: Canvas | undefined;
  let cutIndex: number | undefined;
  let opening = 0;
  let activeFontFamily = FONT_FAMILIES.system;
  let resizeObserver: ResizeObserver | undefined;
  let cropGuides: CardNewsEditorOpenInput["guides"] = [];
  let guideObjects: FabricObject[] = [];

  /** 실제 캔버스 비율은 건드리지 않고, 보이는 CSS 크기만 편집 영역 안에 contain 한다. */
  const fitCanvasToStage = (): void => {
    if (!canvas) return;
    const stageStyle = getComputedStyle(stage);
    const horizontalPadding = Number.parseFloat(stageStyle.paddingLeft)
      + Number.parseFloat(stageStyle.paddingRight);
    const availableWidth = Math.max(1, stage.clientWidth - horizontalPadding);
    const display = fitCardNewsEditorSize(canvas, availableWidth);
    canvas.setDimensions({
      width: `${display.width}px`,
      height: `${display.height}px`,
    }, { cssOnly: true });
  };

  const setStatus = (message: string, kind: "info" | "success" | "error" = "info"): void => {
    status.textContent = message;
    status.dataset.kind = kind;
    status.setAttribute("role", kind === "error" ? "alert" : "status");
    status.hidden = false;
  };

  const activeText = (): Textbox | undefined => {
    const active = canvas?.getActiveObject();
    return active instanceof Textbox ? active : undefined;
  };

  /** 배경 사진은 선택 불가이고, 다중 선택은 레이어 순서가 모호하므로 단일 오브젝트만 돌려준다. */
  const activeObject = (): FabricObject | undefined => {
    const active = canvas?.getActiveObject();
    return active && canvas?.getObjects().includes(active) ? active : undefined;
  };

  const syncControls = (): void => {
    const text = activeText();
    textInput.value = text?.text ?? "";
    fontSelect.value = text ? fontChoiceOf(text) : "maplestory";
    sizeInput.value = String(Math.round(text?.fontSize ?? 48));
    toneSelect.value = text ? toneOf(text) : "light";
    alignSelect.value = text?.textAlign ?? "center";
    const selected = activeObject();
    fontSelect.disabled = !text;
    sizeInput.disabled = !text;
    toneSelect.disabled = !text;
    alignSelect.disabled = !text;
    removeButton.disabled = !selected;
    layerBackButton.disabled = !selected;
    layerFrontButton.disabled = !selected;
    duplicateButton.disabled = !selected;
    root.dataset.hasSelection = String(Boolean(selected));
  };

  const setDrawingMode = (enabled: boolean): void => {
    if (!canvas) return;
    canvas.isDrawingMode = enabled;
    if (enabled) {
      const brush = new PencilBrush(canvas);
      brush.color = cssColor("--accent");
      brush.width = Number(brushSizeInput.value);
      canvas.freeDrawingBrush = brush;
      canvas.discardActiveObject();
    }
    drawButton.setAttribute("aria-pressed", String(enabled));
    root.dataset.drawing = String(enabled);
    canvas.requestRenderAll();
    syncControls();
  };

  const disposeCanvas = (): void => {
    opening += 1;
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    const current = canvas;
    canvas = undefined;
    guideObjects = [];
    cropGuides = [];
    if (current) void current.dispose();
  };

  const close = (): void => {
    disposeCanvas();
    cutIndex = undefined;
    root.hidden = true;
    root.dataset.state = "empty";
    root.dataset.drawing = "false";
    drawButton.setAttribute("aria-pressed", "false");
    guideSelect.disabled = true;
    syncControls();
    status.hidden = true;
  };

  const styleEditableObject = <T extends FabricObject>(object: T): T => {
    const accent = cssColor("--accent");
    object.set({
      borderColor: accent,
      cornerColor: accent,
      cornerStyle: "circle",
      transparentCorners: false,
      centeredRotation: true,
    });
    return object;
  };

  const bringGuidesToFront = (): void => {
    if (!canvas) return;
    for (const guideObject of guideObjects) {
      canvas.moveObjectTo(guideObject, canvas.getObjects().length - 1);
    }
  };

  const clearGuide = (): void => {
    if (canvas && guideObjects.length > 0) canvas.remove(...guideObjects);
    guideObjects = [];
  };

  /** 선택한 SNS 규격에서 사라지는 면을 어둡게 덮는다. 이 오브젝트들은 저장 직전에 숨긴다. */
  const renderGuide = (): void => {
    clearGuide();
    if (!canvas) return;
    const guide = cropGuides.find((candidate) => candidate.id === guideSelect.value);
    if (!guide) {
      canvas.requestRenderAll();
      return;
    }
    const kept = cropRect(canvas, guide, guide.anchor);
    const masked = (left: number, top: number, width: number, height: number): void => {
      if (width <= 0.5 || height <= 0.5 || !canvas) return;
      const mask = new Rect({
        left,
        top,
        width,
        height,
        originX: "left",
        originY: "top",
        fill: cssColor("--ink"),
        opacity: 0.48,
        selectable: false,
        evented: false,
        excludeFromExport: true,
      });
      guideObjects.push(mask);
      canvas.add(mask);
    };
    masked(0, 0, canvas.width, kept.y);
    masked(0, kept.y + kept.height, canvas.width, canvas.height - kept.y - kept.height);
    masked(0, kept.y, kept.x, kept.height);
    masked(kept.x + kept.width, kept.y, canvas.width - kept.x - kept.width, kept.height);
    const strokeWidth = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) * 0.004));
    const outline = new Rect({
      left: kept.x,
      top: kept.y,
      width: kept.width,
      height: kept.height,
      originX: "left",
      originY: "top",
      fill: "transparent",
      stroke: cssColor("--accent"),
      strokeWidth,
      strokeDashArray: [strokeWidth * 2, strokeWidth * 1.4],
      strokeUniform: true,
      selectable: false,
      evented: false,
      excludeFromExport: true,
    });
    guideObjects.push(outline);
    canvas.add(outline);
    bringGuidesToFront();
    canvas.requestRenderAll();
  };

  const renderGuideOptions = (): void => {
    guideSelect.replaceChildren();
    const original = document.createElement("option");
    original.value = "";
    original.textContent = "원본 전체";
    guideSelect.append(original);
    for (const guide of cropGuides) {
      const option = document.createElement("option");
      option.value = guide.id;
      option.textContent = `${guide.label} · ${guide.width}:${guide.height}`;
      guideSelect.append(option);
    }
    guideSelect.value = cropGuides[0]?.id ?? "";
  };

  const addObject = (object: FabricObject): void => {
    if (!canvas) return;
    setDrawingMode(false);
    styleEditableObject(object);
    canvas.add(object);
    canvas.setActiveObject(object);
    object.setCoords();
    bringGuidesToFront();
    canvas.requestRenderAll();
    syncControls();
  };

  const addShape = (kind: "rect" | "circle" | "triangle"): void => {
    if (!canvas) return;
    const shorterSide = Math.min(canvas.width, canvas.height);
    const common = {
      left: canvas.width * 0.36,
      top: canvas.height * 0.38,
      fill: cssColor("--accent"),
      opacity: 0.82,
    };
    if (kind === "rect") {
      addObject(new Rect({
        ...common,
        width: canvas.width * 0.28,
        height: canvas.height * 0.2,
        rx: shorterSide * 0.025,
        ry: shorterSide * 0.025,
      }));
    } else if (kind === "circle") {
      const radius = shorterSide * 0.14;
      addObject(new Circle({
        ...common,
        left: (canvas.width - radius * 2) / 2,
        top: (canvas.height - radius * 2) / 2,
        radius,
      }));
    } else {
      addObject(new Triangle({
        ...common,
        width: shorterSide * 0.3,
        height: shorterSide * 0.28,
      }));
    }
    setStatus("도형을 추가했습니다. 끌어서 위치를 옮기거나 조절점으로 변형하세요.", "success");
  };

  const addImageFile = async (file: File): Promise<void> => {
    const targetCanvas = canvas;
    if (!targetCanvas) return;
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      setStatus("PNG, JPEG, WebP 또는 GIF 이미지 파일을 선택해 주세요.", "error");
      return;
    }
    if (file.size > MAXIMUM_ADDED_IMAGE_BYTES) {
      setStatus("추가 이미지는 10MB 이하만 사용할 수 있습니다.", "error");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setStatus("추가할 이미지를 불러오고 있습니다.");
    try {
      const image = await FabricImage.fromURL(objectUrl);
      if (canvas !== targetCanvas || !image.width || !image.height) return;
      const scale = Math.min(
        1,
        (targetCanvas.width * 0.6) / image.width,
        (targetCanvas.height * 0.6) / image.height,
      );
      image.set({
        left: (targetCanvas.width - image.width * scale) / 2,
        top: (targetCanvas.height - image.height * scale) / 2,
        originX: "left",
        originY: "top",
        scaleX: scale,
        scaleY: scale,
      });
      addObject(image);
      setStatus("이미지를 추가했습니다. 캔버스 안에서 자유롭게 배치할 수 있습니다.", "success");
    } catch {
      setStatus("선택한 이미지 파일을 읽지 못했습니다.", "error");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const moveLayer = (direction: "front" | "back"): void => {
    const object = activeObject();
    if (!canvas || !object) return;
    const objects = canvas.getObjects();
    const index = objects.indexOf(object);
    const nextIndex = direction === "front"
      ? Math.min(objects.length - 1, index + 1)
      : Math.max(1, index - 1);
    canvas.moveObjectTo(object, nextIndex);
    canvas.setActiveObject(object);
    bringGuidesToFront();
    canvas.requestRenderAll();
  };

  const duplicateObject = async (): Promise<void> => {
    const source = activeObject();
    const targetCanvas = canvas;
    if (!source || !targetCanvas) return;
    const clone = await source.clone();
    if (canvas !== targetCanvas) return;
    const offset = Math.max(12, Math.round(Math.min(targetCanvas.width, targetCanvas.height) * 0.025));
    clone.set({
      left: (source.left ?? 0) + offset,
      top: (source.top ?? 0) + offset,
    });
    addObject(clone);
    setStatus("선택한 오브젝트를 복제했습니다.", "success");
  };

  const exportImageWithoutGuide = (): string => {
    if (!canvas) throw new Error("저장할 카드뉴스 캔버스가 없습니다.");
    for (const guideObject of guideObjects) guideObject.set({ visible: false });
    canvas.renderAll();
    try {
      return canvas.toDataURL({ format: "jpeg", quality: 0.92, multiplier: 1 });
    } finally {
      for (const guideObject of guideObjects) guideObject.set({ visible: true });
      canvas.renderAll();
    }
  };

  const addText = (): void => {
    if (!canvas) return;
    const value = textInput.value.trim() || "문구를 입력하세요";
    const fontSize = Math.max(24, Math.round(canvas.width * 0.065));
    const tone = TEXT_TONES.light;
    const text = new Textbox(value, {
      left: canvas.width * 0.15,
      top: canvas.height * 0.42,
      width: canvas.width * 0.7,
      fill: tone.fill,
      backgroundColor: tone.backgroundColor,
      fontFamily: activeFontFamily,
      fontSize,
      fontWeight: 300,
      lineHeight: 1.18,
      textAlign: "center",
      splitByGrapheme: true,
      padding: Math.max(8, Math.round(fontSize * 0.22)),
    });
    addObject(text);
    textInput.value = value;
    sizeInput.value = String(fontSize);
    root.dataset.hasSelection = "true";
    text.enterEditing();
    text.selectAll();
  };

  const removeObject = (): void => {
    const object = activeObject();
    if (!canvas || !object) return;
    canvas.remove(object);
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    syncControls();
  };

  const open = async (input: CardNewsEditorOpenInput): Promise<void> => {
    disposeCanvas();
    const requestId = opening;
    cutIndex = input.cutIndex;
    cropGuides = input.guides;
    renderGuideOptions();
    guideSelect.disabled = true;
    root.hidden = false;
    root.dataset.state = "loading";
    title.textContent = `${input.cutIndex + 1}번 컷 편집`;
    saveButton.disabled = true;
    syncControls();
    setStatus("편집할 이미지를 불러오고 있습니다.");
    root.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });

    try {
      const [image, fontReady] = await Promise.all([
        FabricImage.fromURL(input.imageUrl, { crossOrigin: "anonymous" }),
        loadEditorFont(),
      ]);
      if (requestId !== opening) return;
      const naturalWidth = image.width;
      const naturalHeight = image.height;
      if (!naturalWidth || !naturalHeight) throw new Error("편집할 이미지의 크기를 확인하지 못했습니다.");
      const scale = Math.min(1, EDITOR_MAXIMUM_SIDE / Math.max(naturalWidth, naturalHeight));
      const width = Math.max(1, Math.round(naturalWidth * scale));
      const height = Math.max(1, Math.round(naturalHeight * scale));
      activeFontFamily = fontReady ? FONT_FAMILIES.maplestory : FONT_FAMILIES.system;
      canvas = new Canvas(canvasElement, {
        width,
        height,
        preserveObjectStacking: true,
        selection: true,
      });
      image.set({
        left: 0,
        top: 0,
        originX: "left",
        originY: "top",
        scaleX: width / naturalWidth,
        scaleY: height / naturalHeight,
        selectable: false,
        evented: false,
      });
      canvas.add(image);
      canvas.sendObjectToBack(image);
      renderGuide();
      fitCanvasToStage();
      resizeObserver = new ResizeObserver(fitCanvasToStage);
      resizeObserver.observe(stage);
      canvas.on("selection:created", syncControls);
      canvas.on("selection:updated", syncControls);
      canvas.on("selection:cleared", syncControls);
      canvas.on("text:changed", syncControls);
      canvas.on("path:created", ({ path }) => {
        if (path) {
          styleEditableObject(path);
          bringGuidesToFront();
        }
      });
      canvas.requestRenderAll();
      root.dataset.state = "ready";
      saveButton.disabled = false;
      guideSelect.disabled = false;
      syncControls();
      setStatus(fontReady
        ? "문구·도형·이미지·그림을 추가하고 캔버스에서 자유롭게 배치하세요."
        : "메이플스토리 글꼴을 불러오지 못해 기본 글꼴로 편집합니다.",
      fontReady ? "success" : "error");
    } catch (error) {
      if (requestId !== opening) return;
      root.dataset.state = "error";
      saveButton.disabled = true;
      setStatus(error instanceof Error ? error.message : "카드뉴스 편집기를 열지 못했습니다.", "error");
    }
  };

  root.addEventListener("click", (event) => {
    const target = event.target instanceof HTMLElement ? event.target : undefined;
    const action = target?.closest<HTMLElement>("[data-card-editor-action]")?.dataset.cardEditorAction;
    if (!action) return;
    if (action === "close") close();
    else if (action === "add-text") addText();
    else if (action === "add-rect") addShape("rect");
    else if (action === "add-circle") addShape("circle");
    else if (action === "add-triangle") addShape("triangle");
    else if (action === "add-image") fileInput.click();
    else if (action === "toggle-draw") setDrawingMode(!canvas?.isDrawingMode);
    else if (action === "layer-back") moveLayer("back");
    else if (action === "layer-front") moveLayer("front");
    else if (action === "duplicate") void duplicateObject();
    else if (action === "remove-object") removeObject();
    else if (action === "save") {
      if (!canvas || cutIndex === undefined) return;
      const savingIndex = cutIndex;
      if (canvas.isDrawingMode) setDrawingMode(false);
      canvas.discardActiveObject();
      canvas.requestRenderAll();
      saveButton.disabled = true;
      setStatus("편집한 카드뉴스를 저장하고 있습니다.");
      const image = exportImageWithoutGuide();
      void dependencies.save({ cutIndex: savingIndex, image }).then(() => {
        setStatus("편집한 카드뉴스를 저장했습니다.", "success");
        close();
      }).catch((error: unknown) => {
        saveButton.disabled = false;
        setStatus(error instanceof Error ? error.message : "편집한 이미지를 저장하지 못했습니다.", "error");
      });
    }
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (file) void addImageFile(file);
  });

  brushSizeInput.addEventListener("input", () => {
    if (canvas?.freeDrawingBrush) canvas.freeDrawingBrush.width = Number(brushSizeInput.value);
  });

  guideSelect.addEventListener("change", () => {
    renderGuide();
    const guide = cropGuides.find((candidate) => candidate.id === guideSelect.value);
    setStatus(guide
      ? `${guide.label}에서 어둡게 표시된 부분은 잘리고 점선 안쪽만 남습니다.`
      : "SNS 잘림 가이드를 숨겼습니다.", "success");
  });

  textInput.addEventListener("input", () => {
    const text = activeText();
    if (!canvas || !text) return;
    text.set({ text: textInput.value });
    text.setCoords();
    canvas.requestRenderAll();
  });

  fontSelect.addEventListener("change", () => {
    const text = activeText();
    if (!canvas || !text) return;
    const choice = fontSelect.value as FontChoice;
    const fontFamily = FONT_FAMILIES[choice] ?? FONT_FAMILIES.system;
    text.set({ fontFamily });
    text.initDimensions();
    text.setCoords();
    canvas.requestRenderAll();
  });

  sizeInput.addEventListener("input", () => {
    const text = activeText();
    if (!canvas || !text) return;
    text.set({ fontSize: Number(sizeInput.value) });
    text.setCoords();
    canvas.requestRenderAll();
  });

  toneSelect.addEventListener("change", () => {
    const text = activeText();
    if (!canvas || !text) return;
    const tone = TEXT_TONES[toneSelect.value === "dark" ? "dark" : "light"];
    text.set(tone);
    canvas.requestRenderAll();
  });

  alignSelect.addEventListener("change", () => {
    const text = activeText();
    if (!canvas || !text) return;
    const textAlign = alignSelect.value === "left" || alignSelect.value === "right" ? alignSelect.value : "center";
    text.set({ textAlign });
    canvas.requestRenderAll();
  });

  root.addEventListener("keydown", (event) => {
    const isField = event.target instanceof HTMLInputElement
      || event.target instanceof HTMLTextAreaElement
      || event.target instanceof HTMLSelectElement;
    if (isField || activeText()?.isEditing) return;
    if (event.key === "Delete") {
      removeObject();
      return;
    }
    const object = activeObject();
    if (!canvas || !object || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    if (event.key === "ArrowLeft") object.set({ left: (object.left ?? 0) - distance });
    else if (event.key === "ArrowRight") object.set({ left: (object.left ?? 0) + distance });
    else if (event.key === "ArrowUp") object.set({ top: (object.top ?? 0) - distance });
    else object.set({ top: (object.top ?? 0) + distance });
    object.setCoords();
    canvas.requestRenderAll();
  });

  return { open, close };
}
