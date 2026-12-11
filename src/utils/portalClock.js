export function formatPortalClock(date) {
  const hour = date.getHours()
  return {
    time: (hour % 12 || 12) + ':' + String(date.getMinutes()).padStart(2, '0'),
    period: hour >= 12 ? 'PM' : 'AM',
    date:
      date.getMonth() +
      1 +
      ' 月 ' +
      date.getDate() +
      ' 日 ' +
      ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()],
  }
}

export function lunarDate(date) {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).formatToParts(date)
    const part = (type) => parts.find((item) => item.type === type)?.value || ''
    const day = Number(part('day'))
    const digits = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
    const dayName =
      day <= 10
        ? '初' + digits[day - 1]
        : day < 20
          ? '十' + digits[day - 11]
          : day === 20
            ? '二十'
            : day < 30
              ? '廿' + digits[day - 21]
              : '三十'
    return (
      (part('yearName') ? part('yearName') + '年 ' : '') +
      part('month') +
      (day >= 1 && day <= 30 ? dayName : part('day'))
    )
  } catch {
    return ''
  }
}
