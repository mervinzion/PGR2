import { db } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { username, email, password } = await request.json();

    // Basic validation to ensure required fields are present
    if (!username || !email || !password) {
      return NextResponse.json(
        { error: 'Username, email, and password are required.' },
        { status: 400 }
      );
    }

    // Check if a user with the same email or username already exists
    const existingUserResult = await db.query(
      `SELECT id FROM "User" WHERE email = $1 OR user_name = $2`,
      [email, username]
    );

    if (existingUserResult.rows.length > 0) {
      return NextResponse.json(
        { error: 'A user with this email or username already exists.' },
        { status: 409 } // 409 Conflict is a good status code for duplicates
      );
    }

    // Hash the password for secure storage
    const passwordHash = await hashPassword(password);
    
    // Insert the new user into the database.
    // We only need to provide these three columns.
    // `id`, `created_at`, `last_seen`, and `tokens` will use their default values.
    const newUserResult = await db.query(
      `INSERT INTO "User" (user_name, email, password_hash) VALUES ($1, $2, $3) RETURNING user_name, email`,
      [username, email, passwordHash]
    );

    const newUser = newUserResult.rows[0];

    // Return the new user's basic info to the client, which will proceed to the OTP step.
    return NextResponse.json(
      { username: newUser.user_name, email: newUser.email },
      { status: 201 } // 201 Created
    );

  } catch (error) {
    console.error('Registration Error:', error);
    return NextResponse.json(
      { error: 'An internal server error occurred during registration.' },
      { status: 500 }
    );
  }
}