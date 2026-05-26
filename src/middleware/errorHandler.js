/**
 * Global Error Handler Middleware
 * Formats all errors as JSON payloads.
 */
function errorHandler(err, req, res, next) {
  console.error('Error encountered:', err);

  // Handle Mongoose Validation Error
  if (err.name === 'ValidationError') {
    const errors = Object.keys(err.errors).map(field => ({
      field,
      message: err.errors[field].message
    }));
    return res.status(400).json({ errors });
  }

  // Handle Custom status transition errors or similar 400 Bad Requests
  if (err.status === 400 || err.statusCode === 400) {
    return res.status(400).json({ error: err.message });
  }

  // Handle 404 Not Found if manually thrown
  if (err.status === 404 || err.statusCode === 404) {
    return res.status(404).json({ error: err.message || 'Resource not found' });
  }

  // Fallback to 500 Internal Server Error
  const status = err.status || err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  return res.status(status).json({ error: message });
}

module.exports = errorHandler;
