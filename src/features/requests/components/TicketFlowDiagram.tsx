import type { TicketStage } from '../ticketStages'

type StageState = 'done' | 'current' | 'next'

/** Vòng quay lại đang diễn ra: khách bổ sung thông tin, hoặc nhân viên xử lý lại. */
export type ActiveLoop = 'supplement' | 'redo' | null

interface Layout {
  name: 'wide' | 'tall'
  viewBox: string
  /** Nửa bề ngang của khối trên màn hình; bề sâu luôn bằng một nửa vì chiếu nghiêng 2:1. */
  size: number
  center: (index: number) => [x: number, y: number]
}

const layouts: Layout[] = [
  { name: 'wide', viewBox: '0 0 1000 254', size: 66, center: (index) => [100 + index * 200, 132] },
  { name: 'tall', viewBox: '0 0 344 570', size: 46, center: (index) => [76, 66 + index * 114] },
]

/** Bề dày đế và phần khối đứng trên đế. */
const base = 8
const bodies: Record<StageState, number> = { done: 18, current: 32, next: 6 }
const bodyInset = 11
const radius = 10
const arcX = radius * Math.SQRT2
const arcY = radius / Math.SQRT2

const loops = [
  { key: 'supplement', from: 1, to: 0, label: 'Thiếu thông tin thì bổ sung' },
  { key: 'redo', from: 3, to: 2, label: 'Chưa đồng ý thì xử lý lại' },
] as const

const arc = (sweep: 0 | 1, x: number, y: number) => `A ${arcX} ${arcY} 0 0 ${sweep} ${x} ${y}`

/** Ba mặt nhìn thấy của một khối vuông bo góc, gốc tọa độ ở giữa mặt đáy. */
function faces(size: number, height: number) {
  const inner = size - 2 * radius
  const edge = inner + radius
  const half = radius / 2
  const front = edge / 2
  const top =
    `M ${radius} ${-front - height} L ${edge} ${-half - height} ${arc(1, edge, half - height)} ` +
    `L ${radius} ${front - height} ${arc(1, -radius, front - height)} ` +
    `L ${-edge} ${half - height} ${arc(1, -edge, -half - height)} ` +
    `L ${-radius} ${-front - height} ${arc(1, radius, -front - height)} Z`
  const side = (sign: 1 | -1) => {
    const [out, back] = sign === 1 ? ([1, 0] as const) : ([0, 1] as const)
    return (
      `M ${sign * (inner + arcX)} ${-height} ${arc(out, sign * edge, half - height)} ` +
      `L ${sign * radius} ${front - height} ${arc(out, 0, inner / 2 + arcY - height)} L 0 ${inner / 2 + arcY} ` +
      `${arc(back, sign * radius, front)} L ${sign * edge} ${half} ${arc(back, sign * (inner + arcX), 0)} Z`
    )
  }
  return { top, left: side(-1), right: side(1), reach: inner + arcX }
}

/** Đầu mũi tên tại (x, y), hướng theo (dx, dy). */
function arrowHead(x: number, y: number, dx: number, dy: number) {
  const length = Math.hypot(dx, dy)
  const [ux, uy] = [dx / length, dy / length]
  return `M ${x} ${y} L ${x - 9 * ux - 4.5 * uy} ${y - 9 * uy + 4.5 * ux} L ${x - 9 * ux + 4.5 * uy} ${y - 9 * uy - 4.5 * ux} Z`
}

interface TicketFlowDiagramProps {
  stages: TicketStage[]
  current: number
  loop: ActiveLoop
}

/** Hình minh họa quy trình; nội dung cho trình đọc màn hình nằm ở danh sách bước đi kèm. */
export default function TicketFlowDiagram(props: TicketFlowDiagramProps) {
  return layouts.map((layout) => <Diagram key={layout.name} layout={layout} {...props} />)
}

function Diagram({ layout, stages, current, loop }: TicketFlowDiagramProps & { layout: Layout }) {
  const { size, center } = layout
  const wide = layout.name === 'wide'
  const stateOf = (index: number): StageState => (index < current ? 'done' : index === current ? 'current' : 'next')
  const heightOf = (index: number) => base + bodies[stateOf(index)]
  const plate = faces(size, base)
  const { reach } = plate
  const id = (part: string) => `flow-${layout.name}-${part}`
  const [, , boxWidth, boxHeight] = layout.viewBox.split(' ')

  const link = (index: number) => {
    const [x, y] = center(index)
    const [nextX, nextY] = center(index + 1)
    if (wide) return { x1: x + reach + 6, y1: y, x2: nextX - reach - 6, y2: y }
    return { x1: x, y1: y + size / 2 + 4, x2: nextX, y2: nextY - size / 2 - heightOf(index + 1) - 4 }
  }

  // Đường quay lại chạy trên mặt đất phía sau (hoặc bên trái) khối, bắt đầu và kết thúc ở chỗ khối không che.
  const loopPath = (from: number, to: number) => {
    const [fromX, fromY] = center(from)
    const [toX, toY] = center(to)
    if (wide) {
      const ground = fromY - size / 2
      const start = heightOf(from) + 4
      const end = heightOf(to) + 6
      const middle = (fromX + toX) / 2
      return {
        line: `M ${fromX - start} ${ground - start / 2} L ${middle} ${ground - (fromX - middle) / 2} L ${toX + end} ${ground - end / 2}`,
        head: arrowHead(toX + end, ground - end / 2, -2, 1),
      }
    }
    const left = fromX - reach - 5
    return {
      line: `M ${left} ${fromY - 3} L ${left - 16} ${fromY - 11} L ${left - 16} ${toY + 11} L ${left} ${toY + 3}`,
      head: arrowHead(left, toY + 3, 2, -1),
    }
  }

  return (
    <svg className={`ticket-flow-art ticket-flow-art--${layout.name}`} viewBox={layout.viewBox} aria-hidden="true">
      <defs>
        <pattern id={id('grid')} width="44" height="22" patternUnits="userSpaceOnUse">
          <path className="flow-grid" d="M 0 11 L 22 0 L 44 11 L 22 22 Z" />
        </pattern>
        <radialGradient id={id('fade')}>
          <stop offset="0.35" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </radialGradient>
        <mask id={id('mask')}>
          <rect width={boxWidth} height={boxHeight} fill={`url(#${id('fade')})`} />
        </mask>
        <linearGradient id={id('light')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.38" />
          <stop offset="0.65" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={boxWidth} height={boxHeight} fill={`url(#${id('grid')})`} mask={`url(#${id('mask')})`} />
      {loops.map((item) => {
        const path = loopPath(item.from, item.to)
        const [x, y] = center(item.from)
        return (
          <g key={item.key} className="flow-loop" data-active={loop === item.key}>
            <path className="flow-loop-line" d={path.line} />
            <path className="flow-loop-head" d={path.head} />
            <text
              x={wide ? x - 100 : 152}
              y={wide ? y - size / 2 - 60 : y - 48}
              textAnchor={wide ? 'middle' : 'start'}
              className="flow-note"
            >
              {item.label}
            </text>
          </g>
        )
      })}
      {stages.slice(1).map((stage, index) => {
        const line = link(index)
        return (
          <g
            key={stage.title}
            className="flow-link"
            data-passed={index < current}
            style={{ animationDelay: `${index * 110 + 260}ms` }}
          >
            <line {...line} />
            {index < current && (
              <line
                className="flow-pulse"
                pathLength={100}
                style={{ animationDelay: `${index * 450 + 900}ms` }}
                {...line}
              />
            )}
            <path d={arrowHead(line.x2, line.y2, line.x2 - line.x1, line.y2 - line.y1)} />
          </g>
        )
      })}
      {stages.map((stage, index) => {
        const [x, y] = center(index)
        const state = stateOf(index)
        const height = bodies[state]
        const block = faces(size - bodyInset, height)
        const textX = wide ? x : 152
        const textY = wide ? y + size / 2 + 32 : y - 12
        return (
          <g key={stage.title} data-state={state} className="flow-stage">
            <g transform={`translate(${x} ${y})`}>
              <path
                className="flow-shadow"
                d={faces(size, 0).top}
                style={{ animationDelay: `${index * 110 + 150}ms` }}
              />
              {state === 'current' && <path className="flow-ring" d={faces(size, 0).top} />}
              <g className="flow-block" style={{ animationDelay: `${index * 110}ms` }}>
                <g className="flow-plate">
                  <path className="flow-side-left" d={plate.left} />
                  <path className="flow-side-right" d={plate.right} />
                  <path className="flow-top" d={plate.top} />
                </g>
                <g transform={`translate(0 ${-base})`}>
                  <g className="flow-body">
                    <path className="flow-side-left" d={block.left} />
                    <path className="flow-side-right" d={block.right} />
                    <path className="flow-top" d={block.top} />
                    <path className="flow-light" d={block.top} fill={`url(#${id('light')})`} />
                    <text
                      className="material-symbols-outlined flow-icon"
                      transform={`translate(0 ${-height}) scale(1.2 0.72)`}
                      fontSize={size / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                    >
                      {state === 'done' ? 'check' : stage.icon}
                    </text>
                  </g>
                </g>
              </g>
            </g>
            {state === 'current' && (
              <rect
                className="flow-tag"
                x={wide ? textX - 82 : textX - 12}
                y={textY - 21}
                width={wide ? 164 : 180}
                height={70}
                rx={10}
              />
            )}
            <text x={textX} y={textY} textAnchor={wide ? 'middle' : 'start'} className="flow-title">
              {stage.title}
            </text>
            <text y={textY + 20} textAnchor={wide ? 'middle' : 'start'} className="flow-note">
              {stage.lines.map((line, row) => (
                <tspan key={line} x={textX} dy={row * 18}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
