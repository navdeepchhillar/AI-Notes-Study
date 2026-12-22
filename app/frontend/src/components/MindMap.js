import { useMemo } from "react";
import ReactFlow, { Background, Controls } from "reactflow";
import "reactflow/dist/style.css";
import dagre from "dagre";

const COLORS = ["#c7d2fe", "#d1fae5", "#fef3c7", "#ffffff"];

export default function MindMap({ mindMap }) {
  const { nodes, edges } = useMemo(() => {
    const ids = new Set(mindMap.nodes.map((n) => String(n.id)));
    const edges = mindMap.edges
      .map((e) => ({ source: String(e.from ?? e.source), target: String(e.to ?? e.target) }))
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e, i) => ({ ...e, id: `e${i}`, type: "smoothstep" }));
    const graph = new dagre.graphlib.Graph();
    graph.setDefaultEdgeLabel(() => ({}));
    graph.setGraph({ rankdir: "LR", ranksep: 80, nodesep: 20 });
    mindMap.nodes.forEach((n) => graph.setNode(String(n.id), { width: 200, height: 60 }));
    edges.forEach((e) => graph.setEdge(e.source, e.target));
    dagre.layout(graph);
    const nodes = mindMap.nodes.map((n) => {
      const { x, y } = graph.node(String(n.id));
      return {
        id: String(n.id),
        data: { label: n.label },
        position: { x: x - 100, y: y - 30 },
        sourcePosition: "right",
        targetPosition: "left",
        style: { width: 200, borderRadius: 10, border: "1px solid #94a3b8", background: COLORS[(n.level || 0) % COLORS.length] },
      };
    });
    return { nodes, edges };
  }, [mindMap]);

  return (
    <div className="h-[60vh]">
      <ReactFlow defaultNodes={nodes} defaultEdges={edges} fitView minZoom={0.2}>
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}
