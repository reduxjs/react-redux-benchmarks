'use strict'
if (process.env.NODE_ENV === 'production') {
  module.exports = require('./react-redux-signals.production.min.cjs')
} else {
  module.exports = require('./react-redux-signals.development.cjs')
}