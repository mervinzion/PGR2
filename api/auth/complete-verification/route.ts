import { db } from '@/lib/db';
import { type User } from '@/lib/definitions';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { username, phoneNumber } = await request.json();

    if (!username) {
      return NextResponse.json({ error: 'Missing username.' }, { status: 400 });
    }

    // This is the new logic path
    if (phoneNumber === null) {
        // This is a "fetch-only" request for an already-verified user.
        console.log(`Fetching user data for already-verified user: ${username}`);
        const userResult = await db.query(
          `SELECT id, user_name, email, tokens, phone_verified FROM "User" WHERE user_name = $1 AND phone_verified = true`,
          [username]
        );
        const dbUser = userResult.rows[0];
        if (!dbUser) {
          return NextResponse.json({ error: 'Verified user not found.' }, { status: 404 });
        }

        const finalUser: User = {
          id: dbUser.id,
          username: dbUser.user_name,
          email: dbUser.email,
          tokens: dbUser.tokens,
          phone_verified: dbUser.phone_verified,
        };
        return NextResponse.json(finalUser);
    }
    
    // This is the original logic path for new verifications
    if (!phoneNumber) {
        return NextResponse.json({ error: 'Missing phone number.' }, { status: 400 });
    }

    const result = await db.query(
      `UPDATE "User" 
       SET phone_number = $1, phone_verified = true, last_seen = NOW() 
       WHERE user_name = $2 
       RETURNING id, user_name, email, tokens, phone_verified`,
      [phoneNumber, username]
    );

    const dbUser = result.rows[0];

    if (!dbUser) {
      return NextResponse.json({ error: 'User not found during verification.' }, { status: 404 });
    }

    // Map DB columns to our User type
    const finalUser: User = {
      id: dbUser.id,
      username: dbUser.user_name,
      email: dbUser.email,
      tokens: dbUser.tokens,
      phone_verified: dbUser.phone_verified
    };
    
    return NextResponse.json(finalUser);

  } catch (error) {
    console.error('Verification Completion Error:', error);
    if (error instanceof Error && 'code' in error && error.code === '23505') {
       return NextResponse.json({ error: 'This phone number is already in use.' }, { status: 409 });
    }
    return NextResponse.json({ error: 'An internal server error occurred.' }, { status: 500 });
  }
}