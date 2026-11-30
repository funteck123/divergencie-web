// Who sees what on a ticket.
//   Management: the whole record, including internal Notes (never shown to the sender), the on-hold reason, the picture and the device details.
//   The sender: their own tickets only, with the message, the replies (theirs and support's), the resolution text and whether it is open, on hold or closed.
// Internal notes, on-hold reasons, device details and internal user IDs are removed here, in one place, so no route can forget to do it.
export const MAX_REPLY = 4000;
export const MAX_REPLIES = 200;

/**
 * Who a new ticket belongs to. A Management user who is impersonating an account raises it as themselves: the ticket is theirs, it records which account
 * they were viewing, and that account never sees it (canOpen and ticketsFor go by SenderUserID). Management does not see it as an ordinary admin ticket
 * either, because ImpersonatedUserID is set.
 */
export function ticketOwner(session) {
  if (!session.impersonatorUserId) return { SenderUserID: session.userId, SenderUserType: session.userType };
  return { SenderUserID: session.impersonatorUserId, SenderUserType: "Management", ImpersonatedUserID: session.userId, ImpersonatedUserType: session.userType };
}

/** One reply as the sender sees it: "You" or "Support", no user IDs. */
const replyForSender = (r) => ({ At: r.At, From: r.ByType === "Management" ? "Support" : "You", Text: r.Text });

export function senderView(t) {
  return {
    TicketID: t.TicketID,
    Title: t.Title || "",
    Category: t.Category || "",
    Message: t.Message,
    AttachmentURL: t.AttachmentURL || "",
    HasImage: !!t.HasImage,
    CreatedAt: t.CreatedAt,
    ClosedAt: t.ClosedAt || "",
    CloseMessage: t.CloseMessage || "",
    OnHold: !!t.OnHold && !t.ClosedAt,
    Replies: (Array.isArray(t.Replies) ? t.Replies : []).map(replyForSender),
  };
}

/**
 * The tickets a signed-in person may list: Management gets every ticket as stored; anyone else gets only their own, newest first, in sender view.
 * With `mine`, Management too gets only the tickets they raised themselves, in sender view (the "My tickets" screen).
 */
export function ticketsFor(session, tickets, { mine = false } = {}) {
  if (session.userType === "Management" && !mine) return tickets;
  return tickets
    .filter((t) => t.SenderUserID === session.userId)
    .sort((a, b) => String(b.CreatedAt).localeCompare(String(a.CreatedAt)))
    .map(senderView);
}

/** May this session open this ticket (read it, reply to it, open its picture)? Management any ticket; anyone else only their own. */
export const canOpen = (session, ticket) => session.userType === "Management" || ticket.SenderUserID === session.userId;
