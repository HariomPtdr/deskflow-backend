const Ticket = require('../models/Ticket');
const { computeDerivedFields } = require('../utils/slaUtils');

// Helper for validating status transitions
function isValidTransition(from, to) {
  if (from === to) return true;
  if (from === 'open' && to === 'in_progress') return true;
  if (from === 'in_progress' && (to === 'resolved' || to === 'open')) return true;
  if (from === 'resolved' && (to === 'closed' || to === 'in_progress')) return true;
  if (from === 'closed' && to === 'resolved') return true;
  return false;
}

/**
 * POST /api/tickets
 * Creates a support ticket and returns it with derived fields.
 */
async function createTicket(req, res, next) {
  try {
    const { subject, description, customerEmail, priority } = req.body;

    // Direct error check for field presence to return descriptive error fast
    const fieldErrors = [];
    if (!subject || !subject.trim()) fieldErrors.push({ field: 'subject', message: 'Subject is required' });
    if (!description || !description.trim()) fieldErrors.push({ field: 'description', message: 'Description is required' });
    if (!customerEmail || !customerEmail.trim()) {
      fieldErrors.push({ field: 'customerEmail', message: 'Customer email is required' });
    } else if (!/^\S+@\S+\.\S+$/.test(customerEmail)) {
      fieldErrors.push({ field: 'customerEmail', message: 'Please enter a valid email address' });
    }
    if (!priority || !priority.trim()) {
      fieldErrors.push({ field: 'priority', message: 'Priority is required' });
    } else if (!['low', 'medium', 'high', 'urgent'].includes(priority)) {
      fieldErrors.push({ field: 'priority', message: `${priority} is not a valid priority` });
    }

    if (fieldErrors.length > 0) {
      return res.status(400).json({ errors: fieldErrors });
    }

    const newTicket = new Ticket({
      subject,
      description,
      customerEmail,
      priority,
      status: 'open',
      createdAt: new Date(),
      resolvedAt: null
    });

    const savedTicket = await newTicket.save();
    const finalTicket = computeDerivedFields(savedTicket);
    return res.status(201).json(finalTicket);
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tickets
 * Retrieves all tickets matching the optional filters.
 */
async function getTickets(req, res, next) {
  try {
    const { status, priority, breached } = req.query;
    const query = {};

    if (status) {
      query.status = status;
    }
    if (priority) {
      query.priority = priority;
    }

    // Fetch tickets from database
    const tickets = await Ticket.find(query).sort({ createdAt: -1 });

    // Compute derived fields for each ticket
    let processedTickets = tickets.map(ticket => computeDerivedFields(ticket));

    // Filter by breached status in JS if requested
    if (breached === 'true') {
      processedTickets = processedTickets.filter(ticket => ticket.slaBreached === true);
    }

    return res.status(200).json(processedTickets);
  } catch (error) {
    return next(error);
  }
}

/**
 * PATCH /api/tickets/:id
 * Updates ticket fields (such as status) and validates transitions.
 */
async function updateTicket(req, res, next) {
  try {
    const { id } = req.params;
    const { status, subject, description, customerEmail, priority } = req.body;

    const ticket = await Ticket.findById(id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // Check status transition rules
    if (status && status !== ticket.status) {
      if (!isValidTransition(ticket.status, status)) {
        return res.status(400).json({
          error: `Invalid status transition: cannot move from ${ticket.status} to ${status}`
        });
      }

      // Handle resolvedAt based on transition
      if (status === 'resolved') {
        ticket.resolvedAt = new Date();
      } else if (ticket.status === 'resolved' && status !== 'resolved') {
        ticket.resolvedAt = null;
      }

      ticket.status = status;
    }

    // Update optional other fields if provided
    if (subject !== undefined) ticket.subject = subject;
    if (description !== undefined) ticket.description = description;
    if (customerEmail !== undefined) ticket.customerEmail = customerEmail;
    if (priority !== undefined) ticket.priority = priority;

    const updatedTicket = await ticket.save();
    const finalTicket = computeDerivedFields(updatedTicket);
    return res.status(200).json(finalTicket);
  } catch (error) {
    return next(error);
  }
}

/**
 * DELETE /api/tickets/:id
 * Deletes a support ticket.
 */
async function deleteTicket(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await Ticket.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    return res.status(200).json({ message: 'Ticket deleted' });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tickets/stats
 * Aggregates statistics about status, priorities, and SLA breaches.
 */
async function getStats(req, res, next) {
  try {
    // 1. Group status counts
    const statusCounts = await Ticket.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ]);
    const byStatus = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    statusCounts.forEach(item => {
      if (byStatus.hasOwnProperty(item._id)) {
        byStatus[item._id] = item.count;
      }
    });

    // 2. Group priority counts
    const priorityCounts = await Ticket.aggregate([
      { $group: { _id: '$priority', count: { $sum: 1 } } }
    ]);
    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
    priorityCounts.forEach(item => {
      if (byPriority.hasOwnProperty(item._id)) {
        byPriority[item._id] = item.count;
      }
    });

    // 3. Count SLA breached open / in_progress tickets in JS
    const activeTickets = await Ticket.find({
      status: { $in: ['open', 'in_progress'] }
    });
    
    let slaBreachedOpen = 0;
    activeTickets.forEach(ticket => {
      const computed = computeDerivedFields(ticket);
      if (computed.slaBreached) {
        slaBreachedOpen += 1;
      }
    });

    return res.status(200).json({
      byStatus,
      byPriority,
      slaBreachedOpen
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createTicket,
  getTickets,
  updateTicket,
  deleteTicket,
  getStats
};
