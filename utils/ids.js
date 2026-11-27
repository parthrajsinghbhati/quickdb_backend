function parseId(value) {
  const id = typeof value === 'string' && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : value;
  return Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
}

module.exports = { parseId };
