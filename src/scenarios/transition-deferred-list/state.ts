import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export const ITEM_COUNT = 3000
const WORDS = [
  'alpha',
  'bravo',
  'delta',
  'echo',
  'kilo',
  'lima',
  'oscar',
  'tango',
]
export const FILTERS = ['', 'a', 'al', 'o', 'ta', 'e', 'li', 'k']

export interface Item {
  id: number
  name: string
  price: number
}

interface ListState {
  ids: number[]
  byId: Record<number, Item>
  filter: string
  // When true, the list renders the urgent filter value instead of the
  // useDeferredValue copy.
  direct: boolean
  tick: number
}

const byId: Record<number, Item> = {}
const ids: number[] = []
for (let i = 0; i < ITEM_COUNT; i++) {
  ids.push(i)
  byId[i] = {
    id: i,
    name: `${WORDS[i % WORDS.length]}-${WORDS[(i * 7) % WORDS.length]}-${i}`,
    price: 100 + (i % 37),
  }
}

const initialState: ListState = {
  ids,
  byId,
  filter: '',
  direct: false,
  tick: 0,
}

const listSlice = createSlice({
  name: 'list',
  initialState,
  reducers: {
    setFilter(state, action: PayloadAction<string>) {
      state.filter = action.payload
      state.direct = false
    },
    setFilterDirect(state, action: PayloadAction<string>) {
      state.filter = action.payload
      state.direct = true
    },
    tick(state) {
      state.tick += 1
    },
    bumpPrice(state, action: PayloadAction<number>) {
      state.byId[action.payload].price += 1
    },
  },
})

export const { setFilter, setFilterDirect, tick, bumpPrice } = listSlice.actions

export const rootReducer = { list: listSlice.reducer }

export type RootState = { list: ListState }
