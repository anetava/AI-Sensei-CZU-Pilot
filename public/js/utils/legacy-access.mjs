// Display state for the signed-in Firebase User. The server and rules enforce access.
const identities = new WeakMap();

export function rememberLegacyClaims(user, claims) {
    identities.set(user, {
        admin: claims.platformAdmin === true,
        legacyReader: claims.role === 'professor' && claims.email_verified === true &&
            claims.email === 'profesor@profesor.cz'
    });
}

export function isPlatformAdmin(user) {
    return identities.get(user)?.admin === true;
}

export function canReadLegacyLibrary(user) {
    return isPlatformAdmin(user) || identities.get(user)?.legacyReader === true;
}
