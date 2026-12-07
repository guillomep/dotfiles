import path from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const WORKING_FRAMES = ["◐", "◑"];
const INTERVAL_MS = 1000;

export default function (pi: ExtensionAPI) {
  let timer: ReturnType<typeof setInterval> | null = null;
  let frameIndex = 0;
  let parentWorking = false;
  let currentCtx: ExtensionContext | undefined;
  const activeAgents = new Set<string>();
  const activeWorkflows = new Set<string>();

  const getCwdLabel = () => path.basename(process.cwd());

  const setIdleTitle = (ctx: ExtensionContext) => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    ctx.ui.setTitle(`π - ${getCwdLabel()}`);
  };

  const startWorkingTitle = (ctx: ExtensionContext) => {
    if (timer) return;

    frameIndex = 0;
    ctx.ui.setTitle(`${WORKING_FRAMES[frameIndex]} - ${getCwdLabel()}`);

    timer = setInterval(() => {
      frameIndex = (frameIndex + 1) % WORKING_FRAMES.length;
      ctx.ui.setTitle(`${WORKING_FRAMES[frameIndex]} - ${getCwdLabel()}`);
    }, INTERVAL_MS);
  };

  const updateTitle = () => {
    if (!currentCtx) return;
    if (parentWorking || activeAgents.size > 0 || activeWorkflows.size > 0) {
      startWorkingTitle(currentCtx);
    } else {
      setIdleTitle(currentCtx);
    }
  };

  const trackAgent = (data: unknown) => {
    const agent = data as { id: string; status: string; workflowId?: string };
    if (!agent?.id || agent.workflowId) return;
    if (agent.status === "queued" || agent.status === "running" || agent.status === "steered") {
      activeAgents.add(agent.id);
    } else {
      activeAgents.delete(agent.id);
    }
    updateTitle();
  };

  for (const event of ["created", "started", "completed", "failed"]) {
    pi.events.on(`subagents:${event}`, trackAgent);
  }
  pi.events.on("subagents:workflow_started", (data) => {
    const run = data as { id: string };
    if (run?.id) activeWorkflows.add(run.id);
    updateTitle();
  });
  pi.events.on("subagents:workflow_settled", (data) => {
    const run = data as { id: string };
    if (run?.id) activeWorkflows.delete(run.id);
    updateTitle();
  });
  pi.events.on("subagents:disposed", () => {
    activeAgents.clear();
    activeWorkflows.clear();
    updateTitle();
  });

  pi.on("session_start", (_event, ctx) => {
    currentCtx = ctx;
    updateTitle();
  });

  pi.on("agent_start", (_event, ctx) => {
    currentCtx = ctx;
    parentWorking = true;
    updateTitle();
  });

  pi.on("agent_settled", (_event, ctx) => {
    currentCtx = ctx;
    parentWorking = false;
    updateTitle();
  });

  pi.on("session_shutdown", (_event, ctx) => {
    parentWorking = false;
    activeAgents.clear();
    activeWorkflows.clear();
    currentCtx = undefined;
    setIdleTitle(ctx);
  });
}
