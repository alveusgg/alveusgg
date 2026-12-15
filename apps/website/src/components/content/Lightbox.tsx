import { Dialog, DialogBackdrop, DialogPanel } from "@headlessui/react";
import {
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { classes } from "@/utils/classes";
import { visibleUnderCursor } from "@/utils/dom";

import IconX from "@/icons/IconX";

import Carousel from "./Carousel";

type LightboxProps = {
  open?: string;
  onClose: () => void;
  items: Record<string, ReactNode>;
  className?: string;
};

const Lightbox = ({ open, onClose, items, className }: LightboxProps) => {
  // Whenever the lightbox opens, we want to scroll to the item that was opened
  const [scrollTo, setScrollTo] = useState(open);
  const [previousOpen, setPreviousOpen] = useState(open);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    setScrollTo(open);
  }

  // Track which item is currently scrolled into view
  const [activeKey, setActiveKey] = useState<string>();
  const itemElementsRef = useRef<Record<string, HTMLDivElement>>({});

  // When items render in the carousel, scroll to the item that was opened
  const itemsRef = useCallback(
    (refs: Record<string, HTMLDivElement>) => {
      itemElementsRef.current = refs;

      if (!scrollTo) return;

      const item = refs[scrollTo];
      if (item) {
        item.scrollIntoView({ behavior: "instant", block: "nearest" });
        setScrollTo(undefined);
      }
    },
    [scrollTo],
  );

  // Pause video iframes in the item that just scrolled out of view
  const previousActiveKeyRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const keyToPause = previousActiveKeyRef.current;
    previousActiveKeyRef.current = activeKey;
    if (!keyToPause || keyToPause === activeKey) return;

    const item = itemElementsRef.current[keyToPause];
    if (!item) return;

    item.querySelectorAll("iframe").forEach((iframe) => {
      if (!iframe.src) return;
      const { hostname } = new URL(iframe.src);

      if (hostname.endsWith("youtube-nocookie.com")) {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ event: "command", func: "pauseVideo", args: [] }),
          "*",
        );
      }

      if (hostname.endsWith("streamable.com")) {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ context: "player.js", method: "pause" }),
          "*",
        );
      }
    });
  }, [activeKey]);

  // Allow clicks that go through to the backdrop to close the lightbox
  // Except when the click is part of a drag operation
  const backdropRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const onMouseDown = useCallback((e: MouseEvent) => {
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = false;
  }, []);

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!dragStartPosRef.current) return;

    const deltaX = Math.abs(e.clientX - dragStartPosRef.current.x);
    const deltaY = Math.abs(e.clientY - dragStartPosRef.current.y);

    // Consider it a drag if the mouse has moved more than 5 pixels in any direction
    if (deltaX > 5 || deltaY > 5) {
      isDraggingRef.current = true;
    }
  }, []);

  const onMouseUp = useCallback(() => {
    dragStartPosRef.current = null;

    // Reset isDraggingRef after a short delay to allow click event to fire
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 0);
  }, []);

  const onClick = useCallback(
    (e: MouseEvent) => {
      // Don't close if this click was part of a drag operation
      if (isDraggingRef.current) return;

      const elm = visibleUnderCursor(e.nativeEvent);
      if (elm && backdropRef.current && elm === backdropRef.current) {
        onClose();
      }
    },
    [onClose],
  );

  return (
    <Dialog
      open={!!open}
      onClose={onClose}
      className={classes("fixed inset-0 z-100", className)}
      onClickCapture={onClick}
      onMouseDownCapture={onMouseDown}
      onMouseMoveCapture={onMouseMove}
      onMouseUpCapture={onMouseUp}
    >
      <DialogBackdrop
        className="absolute inset-0 bg-black/75"
        ref={backdropRef}
      />

      <div className="absolute inset-0 p-1 md:p-4 lg:p-8">
        <DialogPanel className="size-full">
          <Carousel
            items={items}
            auto={null}
            className="h-full"
            buttonClassName="px-0 py-6 my-auto text-alveus-tan [&>svg]:size-8 lg:[&>svg]:size-12 hover:text-alveus-green-400"
            itemClassName="basis-full max-w-full"
            itemsRef={itemsRef}
            onChange={setActiveKey}
          />

          <button
            type="button"
            aria-label="Close"
            className="absolute top-4 right-4 z-50 text-alveus-tan transition-colors hover:text-alveus-green-400"
            onClick={onClose}
          >
            <IconX size={32} />
          </button>
        </DialogPanel>
      </div>
    </Dialog>
  );
};

export default Lightbox;
