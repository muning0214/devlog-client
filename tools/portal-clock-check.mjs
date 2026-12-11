import assert from 'node:assert/strict'
import { formatPortalClock, lunarDate } from '../src/utils/portalClock.js'

for (const [hour, minute, time, period] of [
  [0, 0, '12:00', 'AM'], [0, 9, '12:09', 'AM'], [11, 59, '11:59', 'AM'],
  [12, 0, '12:00', 'PM'], [14, 15, '2:15', 'PM'], [23, 59, '11:59', 'PM'],
]) {
  const result = formatPortalClock(new Date(2026, 11, 11, hour, minute))
  assert.equal(result.time, time)
  assert.equal(result.period, period)
  assert.equal(result.date, '12 月 11 日 周五')
}
assert.match(lunarDate(new Date(2026, 11, 11, 12)), /丙午年.*十一月初三/)
assert.match(lunarDate(new Date(2026, 1, 17, 12)), /正月初一/)
assert.equal(lunarDate(new Date('invalid')), '')
console.log('Portal clock: 6 time boundaries, 2 lunar dates and invalid-date fallback passed')
