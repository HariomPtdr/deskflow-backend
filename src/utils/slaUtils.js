const SLA_TARGETS = {
  urgent: 60,
  high: 240,
  medium: 1440,
  low: 4320
};

/**
 * Computes derived fields (ageMinutes, slaBreached) for a ticket.
 * @param {Object} ticket - The mongoose ticket document or plain JS object.
 * @returns {Object} - A plain JS object representing the ticket plus derived fields.
 */
function computeDerivedFields(ticket) {
  // Convert mongoose document to plain object if necessary
  const ticketObj = typeof ticket.toObject === 'function' ? ticket.toObject() : { ...ticket };

  const createdAt = new Date(ticketObj.createdAt);
  const status = ticketObj.status;
  const resolvedAt = ticketObj.resolvedAt ? new Date(ticketObj.resolvedAt) : null;
  const priority = ticketObj.priority;

  // 1. Compute ageMinutes
  let ageMinutes = 0;
  if ((status === 'resolved' || status === 'closed') && resolvedAt) {
    ageMinutes = Math.floor((resolvedAt.getTime() - createdAt.getTime()) / 60000);
  } else {
    ageMinutes = Math.floor((Date.now() - createdAt.getTime()) / 60000);
  }
  // Ensure ageMinutes doesn't end up negative due to clock skew
  if (ageMinutes < 0) ageMinutes = 0;

  // 2. Compute slaBreached
  const slaTarget = SLA_TARGETS[priority] || 0;
  let slaBreached = false;
  if ((status === 'resolved' || status === 'closed') && resolvedAt) {
    slaBreached = ((resolvedAt.getTime() - createdAt.getTime()) / 60000) > slaTarget;
  } else {
    slaBreached = ((Date.now() - createdAt.getTime()) / 60000) > slaTarget;
  }

  return {
    ...ticketObj,
    ageMinutes,
    slaBreached
  };
}

module.exports = {
  SLA_TARGETS,
  computeDerivedFields
};
