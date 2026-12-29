export type Shape = 'round' | 'rectangle' | 'vip'
export type GuestSide = 'groom' | 'bride' | 'unset'
export type Guest = { id: string; name: string; partySize: number; tag: string; side?: GuestSide; tableId: string | null; seatStatus: 'seated' | 'unseated'; note: string }
export type Table = { id: string; name: string; capacity: number; shape: Shape; position: { x: number; y: number }; note: string; locked?: boolean; createdOrder?: number }
export type Data = { tables: Table[]; guests: Guest[] }

