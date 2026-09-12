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
  CardNewsEditorCropChangeInput,
  CardNewsEditorOpenInput,
  CardNewsEditorSaveInput,
} from "./types";

const EDITOR_MAXIMUM_SIDE = 1_600;
const MAXIMUM_ADDED_IMAGE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAPLESTORY_FONT_FAMILY = "PromHub Maplestory Light";
const MAPLESTORY_FONT_URL = "/api/content-studio/font/maplestory-light";

type EditorDependencies = {
  updateGuidePosition(input: CardNewsEditorCropChangeInput): void;
  save(input: CardNewsEditorSaveInput): Promise<void>;
};

type TextTone = "light" | "dark";
type FontChoice = "maplestory" | "system" | "malgun" | "serif" | "mono" | "emoji";
type GuideAxis = "none" | "horizontal" | "vertical";
type DrawingTool = "pen" | "eraser";

const FONT_FAMILIES: Record<FontChoice, string> = {
  maplestory: MAPLESTORY_FONT_FAMILY,
  system: "system-ui, sans-serif",
  malgun: '"Malgun Gothic", "Apple SD Gothic Neo", sans-serif',
  serif: '"Batang", "AppleMyungjo", serif',
  mono: "monospace",
  emoji: '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif',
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
  const brushColorInput = requiredElement<HTMLInputElement>(root, "[data-card-editor-brush-color]");
  const guideSelect = requiredElement<HTMLSelectElement>(root, "[data-card-editor-guide]");
  const placement = requiredElement<HTMLElement>(root, "[data-card-editor-placement]");
  const emojiToggle = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="toggle-emoji"]');
  const emojiPanel = requiredElement<HTMLElement>(root, "[data-card-editor-emoji-panel]");
  const drawButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="toggle-draw"]');
  const eraserButton = requiredElement<HTMLButtonElement>(root, '[data-card-editor-action="toggle-eraser"]');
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
  let backgroundObject: FabricObject | undefined;
  let guideHandle: Rect | undefined;
  let updateGuideGeometry: (() => void) | undefined;
  let drawingTool: DrawingTool = "pen";
  let drawnPaths = new WeakSet<FabricObject>();

  brushColorInput.value = cssColor("--accent");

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

  /** 배경 사진과 크롭 가이드는 편집 오브젝트가 아니며, 다중 선택은 레이어 순서가 모호하다. */
  const activeObject = (): FabricObject | undefined => {
    const active = canvas?.getActiveObject();
    return active
      && canvas?.getObjects().includes(active)
      && active !== backgroundObject
      && !guideObjects.includes(active)
      ? active
      : undefined;
  };

  const editableObjects = (): FabricObject[] => (
    canvas?.getObjects().filter((object) => object !== backgroundObject && !guideObjects.includes(object)) ?? []
  );

  const syncControls = (): void => {
    const text = activeText();
    textInput.value = text?.text ?? "";
    fontSelect.value = text ? fontChoiceOf(text) : "maplestory";
    sizeInput.value = String(Math.round(text?.fontSize ?? 48));
    toneSelect.value = text ? toneOf(text) : "light";
    alignSelect.value = text?.textAlign ?? "center";
    const selected = activeObject();
    const objects = editableObjects();
    const layerIndex = selected ? objects.indexOf(selected) : -1;
    fontSelect.disabled = !text;
    sizeInput.disabled = !text;
    toneSelect.disabled = !text;
    alignSelect.disabled = !text;
    removeButton.disabled = !selected;
    layerBackButton.disabled = layerIndex <= 0;
    layerFrontButton.disabled = layerIndex < 0 || layerIndex >= objects.length - 1;
    duplicateButton.disabled = !selected;
    root.dataset.hasSelection = String(Boolean(selected));
  };

  const setDrawingMode = (enabled: boolean, tool: DrawingTool = drawingTool): void => {
    if (!canvas) return;
    canvas.isDrawingMode = enabled;
    if (enabled) {
      drawingTool = tool;
      const brush = new PencilBrush(canvas);
      brush.color = tool === "eraser" ? "rgba(255, 255, 255, 0.45)" : brushColorInput.value;
      brush.width = Number(brushSizeInput.value);
      canvas.freeDrawingBrush = brush;
      canvas.discardActiveObject();
    }
    drawButton.setAttribute("aria-pressed", String(enabled && drawingTool === "pen"));
    eraserButton.setAttribute("aria-pressed", String(enabled && drawingTool === "eraser"));
    root.dataset.drawing = enabled ? drawingTool : "false";
    canvas.requestRenderAll();
    syncControls();
  };

  const setEmojiPanelOpen = (open: boolean): void => {
    emojiPanel.hidden = !open;
    emojiToggle.setAttribute("aria-expanded", String(open));
  };

  const disposeCanvas = (): void => {
    opening += 1;
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    const current = canvas;
    canvas = undefined;
    backgroundObject = undefined;
    drawnPaths = new WeakSet<FabricObject>();
    guideObjects = [];
    guideHandle = undefined;
    updateGuideGeometry = undefined;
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
    eraserButton.setAttribute("aria-pressed", "false");
    guideSelect.disabled = true;
    placement.hidden = true;
    setEmojiPanelOpen(false);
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

  const selectedGuide = (): CardNewsEditorOpenInput["guides"][number] | undefined => (
    cropGuides.find((candidate) => candidate.id === guideSelect.value)
  );

  const guideAxis = (guide: CardNewsEditorOpenInput["guides"][number]): GuideAxis => {
    if (!canvas) return "none";
    const sourceAspect = canvas.width / canvas.height;
    const targetAspect = guide.width / guide.height;
    if (Math.abs(sourceAspect - targetAspect) < 0.01) return "none";
    return targetAspect < sourceAspect ? "horizontal" : "vertical";
  };

  const clearGuide = (): void => {
    const active = canvas?.getActiveObject();
    if (active && guideObjects.includes(active)) canvas?.discardActiveObject();
    if (canvas && guideObjects.length > 0) canvas.remove(...guideObjects);
    guideObjects = [];
    guideHandle = undefined;
    updateGuideGeometry = undefined;
  };

  /** 선택한 SNS 규격에서 남는 점선 영역을 드래그하면 그 위치를 실제 배포 크롭에 쓴다. */
  const renderGuide = (): void => {
    clearGuide();
    if (!canvas) return;
    const guide = selectedGuide();
    if (!guide) {
      placement.hidden = true;
      canvas.requestRenderAll();
      return;
    }
    const axis = guideAxis(guide);
    if (axis === "none") {
      placement.hidden = true;
      canvas.requestRenderAll();
      return;
    }
    placement.hidden = false;
    placement.textContent = axis === "horizontal"
      ? "점선 테두리를 좌우로 끌어 배포 위치를 조정하세요."
      : "점선 테두리를 위아래로 끌어 배포 위치를 조정하세요.";
    const kept = cropRect(canvas, guide, guide.position);
    const mask = (): Rect => new Rect({
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      originX: "left",
      originY: "top",
      fill: cssColor("--ink"),
      opacity: 0.48,
      selectable: false,
      evented: false,
      excludeFromExport: true,
    });
    const topMask = mask();
    const bottomMask = mask();
    const leftMask = mask();
    const rightMask = mask();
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
    guideHandle = new Rect({
      left: kept.x,
      top: kept.y,
      width: kept.width,
      height: kept.height,
      originX: "left",
      originY: "top",
      fill: "transparent",
      stroke: "rgba(255, 255, 255, 0.01)",
      strokeWidth: Math.max(14, strokeWidth * 5),
      strokeUniform: true,
      perPixelTargetFind: true,
      selectable: true,
      evented: true,
      hasControls: false,
      hasBorders: false,
      lockMovementX: axis === "vertical",
      lockMovementY: axis === "horizontal",
      hoverCursor: axis === "horizontal" ? "ew-resize" : "ns-resize",
      moveCursor: axis === "horizontal" ? "ew-resize" : "ns-resize",
      excludeFromExport: true,
    });
    updateGuideGeometry = () => {
      if (!canvas || !guideHandle) return;
      const maximumLeft = Math.max(0, canvas.width - kept.width);
      const maximumTop = Math.max(0, canvas.height - kept.height);
      const left = axis === "horizontal"
        ? Math.min(maximumLeft, Math.max(0, guideHandle.left ?? 0))
        : kept.x;
      const top = axis === "vertical"
        ? Math.min(maximumTop, Math.max(0, guideHandle.top ?? 0))
        : kept.y;
      guideHandle.set({ left, top });
      outline.set({ left, top });
      topMask.set({ left: 0, top: 0, width: canvas.width, height: top });
      bottomMask.set({ left: 0, top: top + kept.height, width: canvas.width, height: canvas.height - top - kept.height });
      leftMask.set({ left: 0, top, width: left, height: kept.height });
      rightMask.set({ left: left + kept.width, top, width: canvas.width - left - kept.width, height: kept.height });
      guideHandle.setCoords();
    };
    guideObjects.push(topMask, bottomMask, leftMask, rightMask, outline, guideHandle);
    canvas.add(topMask, bottomMask, leftMask, rightMask, outline, guideHandle);
    updateGuideGeometry();
    bringGuidesToFront();
    canvas.requestRenderAll();
  };

  const moveGuide = (): void => {
    const guide = selectedGuide();
    const handle = guideHandle;
    if (!canvas || !guide || !handle || cutIndex === undefined) return;
    updateGuideGeometry?.();
    const axis = guideAxis(guide);
    const maximum = axis === "horizontal"
      ? Math.max(0, canvas.width - handle.width)
      : Math.max(0, canvas.height - handle.height);
    const offset = axis === "horizontal" ? (handle.left ?? 0) : (handle.top ?? 0);
    const position = maximum > 0 ? Math.min(1, Math.max(0, offset / maximum)) : 0.5;
    guide.position = position;
    dependencies.updateGuidePosition({ cutIndex, guideId: guide.id, position });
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
    const targetCanvas = canvas;
    if (!targetCanvas || !object) return;
    const objects = editableObjects();
    const index = objects.indexOf(object);
    const next = direction === "front" ? objects[index + 1] : objects[index - 1];
    if (!next) {
      setStatus(direction === "front" ? "이미 가장 앞에 있습니다." : "이미 가장 뒤에 있습니다.");
      syncControls();
      return;
    }

    // SNS 가이드는 편집 레이어가 아니므로 Fabric 스택에서 잠시 분리한다.
    // 그래야 한 단계 이동이 가이드가 아니라 실제 편집 오브젝트를 기준으로 동작한다.
    const attachedGuides = guideObjects.filter((guideObject) => (
      targetCanvas.getObjects().includes(guideObject)
    ));
    if (attachedGuides.length > 0) targetCanvas.remove(...attachedGuides);
    const changed = direction === "front"
      ? targetCanvas.bringObjectForward(object)
      : targetCanvas.sendObjectBackwards(object);
    if (attachedGuides.length > 0) targetCanvas.add(...attachedGuides);

    targetCanvas.setActiveObject(object);
    object.setCoords();
    bringGuidesToFront();
    targetCanvas.renderAll();
    syncControls();
    setStatus(
      changed
        ? direction === "front"
          ? "선택한 오브젝트를 한 단계 앞으로 옮겼습니다."
          : "선택한 오브젝트를 한 단계 뒤로 옮겼습니다."
        : "레이어 순서를 바꾸지 못했습니다.",
      changed ? "success" : "error",
    );
  };

  const duplicateObject = async (): Promise<void> => {
    const source = activeObject();
    const targetCanvas = canvas;
    if (!source || !targetCanvas) return;
    const clone = await source.clone();
    if (canvas !== targetCanvas || !editableObjects().includes(source)) return;
    const offset = Math.max(12, Math.round(Math.min(targetCanvas.width, targetCanvas.height) * 0.025));
    clone.set({
      left: (source.left ?? 0) + offset,
      top: (source.top ?? 0) + offset,
    });
    if (drawnPaths.has(source)) drawnPaths.add(clone);
    setDrawingMode(false);
    styleEditableObject(clone);
    targetCanvas.add(clone);
    const sourceIndex = targetCanvas.getObjects().indexOf(source);
    targetCanvas.moveObjectTo(clone, sourceIndex + 1);
    targetCanvas.setActiveObject(clone);
    clone.setCoords();
    bringGuidesToFront();
    targetCanvas.requestRenderAll();
    syncControls();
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

  const addEmoji = (value: string): void => {
    if (!canvas || !value) return;
    const fontSize = Math.max(48, Math.round(Math.min(canvas.width, canvas.height) * 0.16));
    const width = fontSize * 1.5;
    const emoji = new Textbox(value, {
      left: (canvas.width - width) / 2,
      top: (canvas.height - fontSize * 1.25) / 2,
      width,
      fill: TEXT_TONES.dark.fill,
      backgroundColor: "transparent",
      fontFamily: FONT_FAMILIES.emoji,
      fontSize,
      fontWeight: "normal",
      lineHeight: 1,
      textAlign: "center",
      splitByGrapheme: false,
      padding: Math.max(6, Math.round(fontSize * 0.1)),
    });
    addObject(emoji);
    setEmojiPanelOpen(false);
    setStatus(`${value} 이모지를 추가했습니다. 끌어서 위치와 크기를 조정하세요.`, "success");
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
    setEmojiPanelOpen(false);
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
      backgroundObject = image;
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
      canvas.on("object:moving", ({ target }) => {
        if (target === guideHandle) moveGuide();
      });
      canvas.on("object:modified", ({ target }) => {
        if (target === guideHandle) {
          moveGuide();
          const guide = selectedGuide();
          if (guide) setStatus(`${guide.label} 배포 위치를 저장했습니다.`, "success");
        }
      });
      canvas.on("path:created", ({ path }) => {
        if (!path) return;
        if (drawingTool === "eraser") {
          const erased = canvas?.getObjects().filter((object) => (
            object !== path
            && drawnPaths.has(object)
            && (object.intersectsWithObject(path) || object.isContainedWithinObject(path) || path.isContainedWithinObject(object))
          )) ?? [];
          canvas?.remove(path, ...erased);
          for (const object of erased) drawnPaths.delete(object);
          canvas?.requestRenderAll();
          setStatus(erased.length > 0 ? `그린 선 ${erased.length}개를 지웠습니다.` : "지울 선 위를 문질러 주세요.", "success");
          return;
        }
        drawnPaths.add(path);
        styleEditableObject(path);
        bringGuidesToFront();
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
    const emojiButton = target?.closest<HTMLButtonElement>("[data-card-editor-emoji]");
    if (emojiButton?.dataset.cardEditorEmoji) {
      addEmoji(emojiButton.dataset.cardEditorEmoji);
      return;
    }
    const action = target?.closest<HTMLElement>("[data-card-editor-action]")?.dataset.cardEditorAction;
    if (!action) return;
    if (action !== "toggle-emoji") setEmojiPanelOpen(false);
    if (action === "close") close();
    else if (action === "add-text") addText();
    else if (action === "add-rect") addShape("rect");
    else if (action === "add-circle") addShape("circle");
    else if (action === "add-triangle") addShape("triangle");
    else if (action === "add-image") fileInput.click();
    else if (action === "toggle-emoji") setEmojiPanelOpen(emojiPanel.hidden);
    else if (action === "toggle-draw") {
      const enabled = !canvas?.isDrawingMode || drawingTool !== "pen";
      setDrawingMode(enabled, "pen");
      if (enabled) setStatus("펜으로 자유롭게 그리세요.", "success");
    }
    else if (action === "toggle-eraser") {
      const enabled = !canvas?.isDrawingMode || drawingTool !== "eraser";
      setDrawingMode(enabled, "eraser");
      if (enabled) setStatus("지우개로 그린 선을 문질러 지우세요.", "success");
    }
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

  brushColorInput.addEventListener("input", () => {
    if (canvas?.freeDrawingBrush && drawingTool === "pen") canvas.freeDrawingBrush.color = brushColorInput.value;
  });

  guideSelect.addEventListener("change", () => {
    renderGuide();
    const guide = cropGuides.find((candidate) => candidate.id === guideSelect.value);
    setStatus(guide
      ? `${guide.label}에서 점선 테두리를 마우스로 끌어 배포 위치를 정하세요.`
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
