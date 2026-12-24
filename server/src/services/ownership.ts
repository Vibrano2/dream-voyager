import { hasScope, AdminScope } from './adminScopes.js';

// Cross-user isolation policy (checklist 01). MySQL has no RLS, so every
// route that touches a user-owned row must pass one of these checks (or
// scope the SQL itself with `AND user_id = ?`, which payments/deliveries
// do). Pure functions so the policy is unit-tested without a database;
// routes must not hand-roll `row.user_id !== req.user.id` comparisons.

export interface Actor {
    id: string;
    scopes?: readonly string[];
}

// Owner-only access (e.g. paying for a booking: even an admin may not
// pay for someone else's booking).
export const isOwner = (actorId: string | undefined, ownerId: unknown): boolean =>
    !!actorId && typeof ownerId === 'string' && ownerId.length > 0 && actorId === ownerId;

// Owner, or an admin holding the named scope ('super' passes via hasScope).
export const canAccessOwned = (
    actor: Actor,
    ownerId: unknown,
    adminScope?: AdminScope
): boolean =>
    isOwner(actor.id, ownerId) ||
    (adminScope !== undefined && hasScope(actor.scopes, adminScope));

// List scoping: returns the user_id a list query must be filtered to, or
// null for "all rows" (only for admins holding the scope). A non-admin
// always gets their own id back — never null, never someone else's.
export const listScopeUserId = (actor: Actor, adminScope: AdminScope): string | null =>
    hasScope(actor.scopes, adminScope) ? null : actor.id;
