import { type ReactNode, useCallback, useEffect, useMemo } from "react";

import { type RouterInputs, trpc } from "@/utils/trpc";

import useSubscriberAccess from "@/hooks/subscription";
import type { UseTooltipProps } from "@/hooks/tooltip";

import IconVideoCamera from "@/icons/IconVideoCamera";

import ActionButton from "./ActionButton";
import ActionPreviewTooltip from "./ActionPreviewTooltip";

type Command = RouterInputs["stream"]["runCommand"];

interface RunCommandButtonProps extends Command {
  subOnly?: boolean;
  tooltip?: {
    text?: string;
    placement?: UseTooltipProps["placement"];
    offset?: UseTooltipProps["offset"];
  };
  icon?: ({ className }: { className: string }) => ReactNode;
  onClick?: () => void;
  className?: string;
}

const RunCommandButton = ({
  command,
  args,
  subOnly = false,
  tooltip,
  icon = IconVideoCamera,
  onClick,
  className,
}: RunCommandButtonProps) => {
  const { hasScopes, subscription } = useSubscriberAccess(subOnly);

  const {
    mutateAsync: runCommand,
    status,
    reset,
  } = trpc.stream.runCommand.useMutation();
  const onClickRun = useCallback(async () => {
    await runCommand({
      command,
      args,
    });
    onClick?.();
  }, [runCommand, command, args, onClick]);

  const statusText = {
    idle: undefined,
    pending: "Sending command...",
    success: "Command sent!",
    error: "Error sending command",
  }[status];

  // Clear the status text a moment after the command finishes
  useEffect(() => {
    if (status !== "success" && status !== "error") return;
    const timeout = setTimeout(reset, 2000);
    return () => clearTimeout(timeout);
  }, [status, reset]);

  const textTooltip = tooltip?.text ?? "Run command";
  const previewTooltip = useMemo(
    () => (
      <ActionPreviewTooltip
        preview={`!${[command, ...(args ?? [])].join(" ")}`}
      >
        {textTooltip}
      </ActionPreviewTooltip>
    ),
    [command, args, textTooltip],
  );

  if (!hasScopes || (subOnly && !subscription.data)) return null;

  return (
    <ActionButton
      onClick={onClickRun}
      icon={icon}
      tooltip={{
        content: statusText ?? previewTooltip,
        aria: statusText ?? textTooltip,
        force: !!statusText,
        placement: tooltip?.placement,
        offset: tooltip?.offset,
        className: "z-110",
      }}
      className={className}
    />
  );
};

export default RunCommandButton;
