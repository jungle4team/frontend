// 글과 구분선 블록의 꾸밈 값
import type { BlockType } from './layout'

export type Deco = {
  text?: string
  /** 글자 크기(px). 없으면 18 */
  size?: number
  bold?: boolean
  /** 없으면 가운데 */
  align?: 'left' | 'right'
  /** 'sub'·'teal'·'up'·'dn'이나 #rrggbb. 없으면 기본 색 */
  color?: string
  /** 구분선 방향. 없으면 가로 */
  dir?: 'v'
  /** 구분선 굵기(px). 없으면 2 */
  weight?: number
  /** 구분선 모양. 없으면 실선 */
  dash?: 'dashed' | 'dotted'
}

export const TEXT_LENGTH = 200
export const TEXT_SIZE = { min: 10, max: 96, first: 18 }
export const SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64, 80, 96]
export const LINE_WEIGHT = { min: 1, max: 10, first: 2 }
export const INKS = [
  { value: '', label: '기본 색' },
  { value: 'sub', label: '회색' },
  { value: 'teal', label: '초록' },
  { value: 'up', label: '빨강' },
  { value: 'dn', label: '파랑' },
]

export const isDeco = (type: BlockType) => type === 'txt' || type === 'line' || type === 'tabs'

const between = (value: unknown, { min, max }: { min: number; max: number }): value is number => Number.isInteger(value) && (value as number) >= min && (value as number) <= max

/** 저장한 값에서 아는 것만 골라 담는다 */
export function readDeco(value: unknown): Deco | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { text, size, bold, align, color, dir, weight, dash } = value as Record<string, unknown>
  const deco: Deco = {
    ...(typeof text === 'string' && text && { text: text.slice(0, TEXT_LENGTH) }),
    ...(between(size, TEXT_SIZE) && { size }),
    ...(bold === true && { bold }),
    ...((align === 'left' || align === 'right') && { align }),
    ...(typeof color === 'string' && (INKS.some((ink) => ink.value && ink.value === color) || /^#[0-9a-f]{6}$/i.test(color)) && { color }),
    ...(dir === 'v' && { dir }),
    ...(between(weight, LINE_WEIGHT) && { weight }),
    ...((dash === 'dashed' || dash === 'dotted') && { dash }),
  }
  return Object.keys(deco).length ? deco : undefined
}
