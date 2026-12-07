import { describe, expect, it } from "vitest";
import { moveProjectOrder, reconcileProjectOrder } from "@/project-sidebar/projectOrder.js";

const key = (hostId: string, id: string) => JSON.stringify([hostId, id]);
const local = (id: string) => key("local", id);

describe("reconcileProjectOrder", () => {
  it("prepends projects the client has not ordered yet in directory order", () => {
    // 手机远控、TapMaker 恢复等入口没有 prepend 回调；Host 目录已把新项目排在最前，
    // 合并时按目录顺序前插，不能像旧逻辑那样追加到末尾。
    expect(
      reconcileProjectOrder([local("b"), local("a")], [local("new"), local("b"), local("a")]),
    ).toEqual([local("new"), local("b"), local("a")]);
  });

  it("keeps multiple unrecorded projects in directory order", () => {
    expect(reconcileProjectOrder([local("a")], [local("n1"), local("n2"), local("a")])).toEqual([
      local("n1"),
      local("n2"),
      local("a"),
    ]);
  });

  it("keeps manually moved order and temporarily offline entries", () => {
    const offline = key("remote:ssh:studio", "p1");
    // 离线条目不在当前目录里也必须保留原位置，不能被新项目或清理逻辑挤走。
    expect(
      reconcileProjectOrder([local("b"), offline, local("a")], [local("a"), local("b")]),
    ).toEqual([local("b"), offline, local("a")]);
  });

  it("dedupes keys and ignores entries already recorded", () => {
    expect(
      reconcileProjectOrder(
        [local("b"), local("a")],
        [local("b"), local("a"), local("b"), local("a")],
      ),
    ).toEqual([local("b"), local("a")]);
  });

  it("replaces upgraded legacy entry keys in place", () => {
    const legacy = key("remote", "legacy:entry-1");
    const upgraded = key("remote", "project-1");
    // 首次升级后 projectId/Host 会变；按入口 ID 原位换键，不能被当成新项目前插。
    expect(
      reconcileProjectOrder(
        [local("p1"), legacy],
        [upgraded, local("p1")],
        new Map([["legacy:entry-1", upgraded]]),
      ),
    ).toEqual([local("p1"), upgraded]);
  });
});

describe("moveProjectOrder", () => {
  it("reorders only the dragged section and keeps offline entries untouched", () => {
    const offline = key("remote:ssh:studio", "p1");
    const saved = [local("a"), offline, local("b"), local("c")];
    expect(
      moveProjectOrder(saved, [local("a"), local("b"), local("c")], local("a"), local("c")),
    ).toEqual([local("b"), offline, local("c"), local("a")]);
  });

  it("creates an order entry for a section member the client has not recorded", () => {
    const saved = [local("a"), local("b")];
    expect(
      moveProjectOrder(saved, [local("a"), local("b"), local("new")], local("new"), local("a")),
    ).toEqual([local("new"), local("a"), local("b")]);
  });
});
