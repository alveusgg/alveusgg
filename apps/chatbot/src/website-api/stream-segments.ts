import { api, callApi } from "@/website-api/index";

export async function startStreamSegment(command: string, channelId: string) {
  return callApi(() =>
    api.streamSegments.startSegment.mutate({ command, channelId }),
  );
}
