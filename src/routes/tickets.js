const express = require('express');
const router = express.Router();
const ticketController = require('../controllers/ticketController');

// GET /api/tickets/stats - Fetch aggregated stats
// IMPORTANT: Defined BEFORE /api/tickets/:id to prevent swallowing
router.get('/stats', ticketController.getStats);

// POST /api/tickets - Create a ticket
router.post('/', ticketController.createTicket);

// GET /api/tickets - Fetch all tickets (supports optional query filters)
router.get('/', ticketController.getTickets);

// PATCH /api/tickets/:id - Update ticket (e.g. status transitions)
router.patch('/:id', ticketController.updateTicket);

// DELETE /api/tickets/:id - Delete a ticket
router.delete('/:id', ticketController.deleteTicket);

module.exports = router;
