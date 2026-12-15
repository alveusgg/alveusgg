import {
  ControlButton,
  Controls,
  type CoordinateExtent,
  type Node,
  type NodeProps,
  ReactFlow,
  type ReactFlowInstance,
  useOptionsStore,
  useReactFlow,
  useViewportStore,
} from "@xyflow/react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { DonorTree, TreeAnnotation } from "@/data/donor-trees";

import { classes } from "@/utils/classes";

import useTooltip from "@/hooks/tooltip";

import IconArrowsIn from "@/icons/IconArrowsIn";
import IconArrowsOut from "@/icons/IconArrowsOut";

import "@xyflow/react/dist/style.css";

// xyflow zoom at which we swap from the optimized thumbnail to the full-res image.
const FULL_RES_ZOOM = 0.3;

// Extra pixels added on every side of each annotation node to extend the hover zone.
const ANNOTATION_HOVER_PADDING = 32;

// The highlight bleeds this many pixels beyond the engraved name so it reads
// as a marker rather than a tight crop (boxes average ~86x18px on the image).
const ANNOTATION_HIGHLIGHT_PADDING = 8;

// Image-pixel size of the region framed when zooming to a searched name.
// Boxes are tiny relative to the ~6000px-wide images, so fitting them directly
// would zoom in far too close; frame a fixed context region instead.
const FOCUS_WIDTH = 600;
const FOCUS_HEIGHT = 340;

// --- Image node ---

type ImageData = Record<string, unknown> & { image: DonorTree["image"] };

const TreeImageNode = ({ data }: NodeProps<Node<ImageData>>) => {
  // Boolean selector so this only re-renders when crossing the threshold, not
  // on every pan/zoom frame. The panZoom guard matters: for the first frames
  // after mount the store viewport is a hardcoded zoom 1 (above
  // FULL_RES_ZOOM), which would fire the high-res request on every mount before
  // the initial fit applies.
  const panZoomReady = useOptionsStore((s) => s.panZoom !== null);
  const zoomedIn = useViewportStore((s) => s.transform[2] >= FULL_RES_ZOOM);
  const crossedThreshold = panZoomReady && zoomedIn;
  // Latch on: once the user has zoomed in far enough to load the high-res
  // image, keep it mounted even after zooming back out — there's no benefit to
  // tearing it down and re-fetching it next time they zoom in.
  const [showFullRes, setShowFullRes] = useState(false);
  useEffect(() => {
    if (crossedThreshold) setShowFullRes(true);
  }, [crossedThreshold]);

  return (
    <div
      className="pointer-events-none relative select-none"
      style={{ width: data.image.width, height: data.image.height }}
    >
      {/* Optimized thumbnail — always present, visible while full-res loads.
          Lazy (no priority): several panels are mounted at once in the
          carousel, so only the on-screen one should fetch up front. */}
      <Image
        src={data.image}
        alt=""
        fill
        sizes="(max-width: 1024px) 100vw, 1024px"
        draggable={false}
      />
      {/* High-res — fetched on demand, overlays thumbnail once zoomed in.
          unoptimized serves the original file untouched: the engraved names
          are only legible at the source resolution, so we must not let Next
          downscale it to a device-size variant. */}
      {showFullRes && (
        <Image src={data.image} alt="" fill unoptimized draggable={false} />
      )}
    </div>
  );
};

// --- Annotation node ---

type AnnotationData = Record<string, unknown> & {
  name: string;
  active: boolean;
};

// The node bounds are expanded by ANNOTATION_HOVER_PADDING on every side so the
// whole node acts as the hover zone, while the visual rectangle is inset back
// to just around the engraved name.
const AnnotationNode = ({ data }: NodeProps<Node<AnnotationData>>) => {
  const { props, element } = useTooltip({
    content: data.name,
    placement: "top",
    offset: 8,
  });

  return (
    // pointer-events-auto is required: xyflow disables pointer events on
    // non-interactive node wrappers, which would kill the hover tooltip.
    <div className="group pointer-events-auto relative size-full" {...props}>
      <div
        style={{
          inset: ANNOTATION_HOVER_PADDING - ANNOTATION_HIGHLIGHT_PADDING,
          borderWidth: 3,
        }}
        className={classes(
          "absolute rounded-sm border-transparent group-hover:border-gray-400/60",
          // Border only — a background fill makes the engraved text hard to read.
          data.active && "ring-4 ring-yellow-400",
        )}
      />
      {element}
    </div>
  );
};

const nodeTypes = {
  treeImage: TreeImageNode,
  annotation: AnnotationNode,
};

// --- Zoom floor ---

// Mirrors fitView's default padding of "5%", which xyflow resolves to whole
// pixels on each side of each axis.
const FIT_PADDING = 0.05;
const fitAxisZoom = (viewport: number, content: number) =>
  (viewport - 2 * Math.floor(viewport * FIT_PADDING)) / content;

// Keeps the zoom floor at the fitted zoom for the current panel size, so the
// image can always be zoomed out to exactly fit but no further — including
// after the panel resizes (window resize, phone rotation). Must render inside
// <ReactFlow> to read the store.
const PanelMinZoom = ({
  image,
  onChange,
  active,
}: {
  image: DonorTree["image"];
  onChange: (minZoom: number) => void;
  // True while a searched name is focused. When set, the auto re-fit below is
  // suppressed: on a cross-tree search the panel remounts and fitZoom settles
  // from null, which would otherwise fire a whole-tree fitView that stomps the
  // zoom-to-name animation.
  active: boolean;
}) => {
  // Rendered inside <ReactFlow>, so the instance is available from context.
  const reactFlow = useReactFlow();
  const fitZoom = useViewportStore((s) =>
    s.width && s.height
      ? Math.min(
          fitAxisZoom(s.width, image.width),
          fitAxisZoom(s.height, image.height),
        )
      : null,
  );
  const prevFitZoomRef = useRef<number | null>(null);

  useEffect(() => {
    if (!fitZoom) return;
    onChange(fitZoom);
    if (!active) {
      const zoom = reactFlow.getZoom();
      // Re-fit if the panel grew past the current zoom, or if the user was
      // sitting at the old floor (fully zoomed out) when the panel resized.
      const wasAtFloor =
        prevFitZoomRef.current !== null &&
        zoom <= prevFitZoomRef.current + 1e-4;
      if (zoom < fitZoom - 1e-6 || wasAtFloor)
        reactFlow.fitView({ duration: 0 });
    }
    prevFitZoomRef.current = fitZoom;
  }, [fitZoom, reactFlow, onChange, active]);

  return null;
};

// --- Main panel ---

type Props = {
  tree: DonorTree;
  activeAnnotation: TreeAnnotation | null;
  // When set, a control button is shown that calls this to toggle the
  // page-level fullscreen overlay (see the donor-trees page).
  onToggleFullscreen?: () => void;
  // True when this panel is the one rendered inside the fullscreen overlay:
  // fills its container instead of using the inline aspect-video frame, and
  // the toggle button collapses rather than expands.
  fullscreen?: boolean;
  // Whether this panel is the carousel's current (centered) tree. When it
  // stops being current the view resets to the whole tree (see below).
  current?: boolean;
};

export default function DonorTreePanel({
  tree,
  activeAnnotation,
  onToggleFullscreen,
  fullscreen = false,
  current = true,
}: Props) {
  // The instance is only stored once the initial fit has completed, so the
  // effects below never race against it. NOTE: do not gate viewport work on
  // useNodesInitialized — it never turns true for these handle-less nodes.
  const [flow, setFlow] = useState<ReactFlowInstance | null>(null);
  // Maintained by PanelMinZoom at the fitted zoom for the current panel size,
  // so the image cannot be zoomed out smaller than the panel.
  const [minZoom, setMinZoom] = useState(0.02);

  const handleInit = useCallback(async (instance: ReactFlowInstance) => {
    // fitView is queued internally until nodes are measured, so awaiting it
    // guarantees the initial fit has been applied before we continue.
    await instance.fitView({ duration: 0 });
    setFlow(instance);
  }, []);

  // Zoom to the searched name. On a fresh mount (a search that switched trees)
  // this runs once flow is set, right after the initial whole-tree fit; on the
  // same tree it runs when activeAnnotation changes. PanelMinZoom is told a
  // name is active so its auto-refit doesn't stomp this on the remount.
  useEffect(() => {
    if (!flow || !activeAnnotation) return;
    const [x1, y1, x2, y2] = activeAnnotation.box;
    const width = Math.max(x2 - x1, FOCUS_WIDTH);
    const height = Math.max(y2 - y1, FOCUS_HEIGHT);
    flow.fitBounds(
      {
        x: (x1 + x2 - width) / 2,
        y: (y1 + y2 - height) / 2,
        width,
        height,
      },
      { padding: "5%", duration: 800 },
    );
  }, [flow, activeAnnotation]);

  // Reset to the whole-tree view when this panel stops being the carousel's
  // current tree, so returning to it shows the tree fitted (matching the old
  // remount-on-switch behaviour) rather than wherever it was last left. This
  // runs while the panel is off-screen, so there's no visible jump.
  const wasCurrentRef = useRef(current);
  useEffect(() => {
    if (wasCurrentRef.current && !current && flow)
      flow.fitView({ duration: 0 });
    wasCurrentRef.current = current;
  }, [current, flow]);

  // Only the visible tree carries its ~420 annotation nodes (each with a
  // tooltip hook); off-screen carousel panels render image-only so we don't
  // mount six full canvases at once. A tree gains its annotations when it
  // becomes current (or in the fullscreen overlay).
  const showAnnotations = current || fullscreen;

  const baseNodes = useMemo<Node[]>(() => {
    const imageNode: Node<ImageData> = {
      id: "image",
      type: "treeImage",
      position: { x: 0, y: 0 },
      data: { image: tree.image },
      style: { width: tree.image.width, height: tree.image.height },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
    };
    if (!showAnnotations) return [imageNode];

    const annNodes: Node<AnnotationData>[] = tree.annotations.map((ann, i) => {
      const [x1, y1, x2, y2] = ann.box;
      return {
        id: `ann-${i}`,
        type: "annotation",
        position: {
          x: x1 - ANNOTATION_HOVER_PADDING,
          y: y1 - ANNOTATION_HOVER_PADDING,
        },
        data: { name: ann.name, active: false },
        style: {
          width: x2 - x1 + 2 * ANNOTATION_HOVER_PADDING,
          height: y2 - y1 + 2 * ANNOTATION_HOVER_PADDING,
        },
        draggable: false,
        connectable: false,
        selectable: false,
        focusable: false,
      };
    });

    return [imageNode, ...annNodes];
  }, [tree, showAnnotations]);

  // Flip the `active` highlight on just the searched node, reusing every other
  // node's identity so xyflow only re-renders the one that changed. The flag
  // MUST flow through this controlled `nodes` prop: instance.setNodes is a
  // silent no-op without defaultNodes/onNodesChange (see xyflow BatchProvider).
  const nodes = useMemo<Node[]>(() => {
    if (!activeAnnotation) return baseNodes;
    return baseNodes.map((node) =>
      node.type === "annotation" &&
      (node.data as AnnotationData).name === activeAnnotation.name
        ? { ...node, data: { ...node.data, active: true } }
        : node,
    );
  }, [baseNodes, activeAnnotation]);

  // Clamp panning to exactly the image bounds. xyflow keeps this extent
  // covering the viewport, so once the image is larger than the viewport
  // (zoomed in) its edges can never move inside the viewport — you can't pan
  // past the image into empty space.
  const translateExtent = useMemo<CoordinateExtent>(
    () => [
      [0, 0],
      [tree.image.width, tree.image.height],
    ],
    [tree.image.width, tree.image.height],
  );

  return (
    <div
      className={classes(
        "relative overflow-hidden bg-alveus-tan",
        fullscreen
          ? "size-full rounded-2xl"
          : "aspect-video w-full rounded-2xl border border-alveus-green-300/20 shadow-lg",
      )}
    >
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={nodeTypes}
        minZoom={minZoom}
        maxZoom={4}
        translateExtent={translateExtent}
        fitView
        // NOTE: onlyRenderVisibleElements is incompatible with the awaited
        // fitView in handleInit — unrendered nodes never get measured, so the
        // promise never resolves and `flow` stays null.
        // Until the initial fit applies, the viewport defaults to zoom 1,
        // which is above FULL_RES_ZOOM and would fire the full-res image
        // request on every mount. Start far below the threshold instead.
        defaultViewport={{ x: 0, y: 0, zoom: 0.05 }}
        onInit={handleInit}
        proOptions={{ hideAttribution: true }}
        forceColorMode="light"
      >
        <Controls showInteractive={false}>
          {onToggleFullscreen && (
            <ControlButton
              onClick={onToggleFullscreen}
              title={fullscreen ? "Exit fullscreen" : "View fullscreen"}
              aria-label={fullscreen ? "Exit fullscreen" : "View fullscreen"}
            >
              {fullscreen ? <IconArrowsIn /> : <IconArrowsOut />}
            </ControlButton>
          )}
        </Controls>
        <PanelMinZoom
          image={tree.image}
          onChange={setMinZoom}
          active={activeAnnotation !== null}
        />
      </ReactFlow>
    </div>
  );
}
