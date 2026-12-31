import { z } from "zod";

import { startStreamSegment } from "@/server/db/stream-segments";
import { router, sharedKeyProcedure } from "@/server/trpc/trpc";

export const streamSegmentsRouter = router({
  // The chatbot checks that the user is allowed to start segments
  startSegment: sharedKeyProcedure
    .input(z.object({ command: z.string(), channelId: z.string() }))
    .mutation(({ input }) =>
      startStreamSegment(input.command, input.channelId),
    ),
});
