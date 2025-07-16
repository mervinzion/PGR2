import { db } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { username, password, googleUser } = await request.json();

    if (googleUser) {
      // --- Handle Google Sign-In ---
      const { name, email } = googleUser;
      
      // Fetch user_name and phone_verified status
      let userResult = await db.query(`SELECT user_name, email, phone_verified FROM "User" WHERE email = $1`, [email]);
      let user = userResult.rows[0];

      if (user) {
        // User exists, update last_seen and log them in
        await db.query(`UPDATE "User" SET last_seen = NOW() WHERE email = $1`, [email]);
        // Return phone_verified status
        return NextResponse.json({ 
          username: user.user_name, 
          email: user.email, 
          phone_verified: user.phone_verified 
        });
      } else {
        // New Google user, create account. Phone is not yet verified.
        const newUserResult = await db.query(
          `INSERT INTO "User" (user_name, email, password_hash, email_verified) VALUES ($1, $2, 'G', true) RETURNING user_name, email`,
          [name, email]
        );
        const newUser = newUserResult.rows[0];
        // New users are never phone-verified yet
        return NextResponse.json({ 
          username: newUser.user_name, 
          email: newUser.email, 
          phone_verified: false 
        });
      }

    } else {
      // --- Handle Credential Sign-In ---
      // Fetch user_name, email, password_hash, and phone_verified status
      const userResult = await db.query(`SELECT user_name, email, password_hash, phone_verified FROM "User" WHERE user_name = $1`, [username]);
      const user = userResult.rows[0];

      if (!user) {
        return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
      }

      if (user.password_hash === 'G') {
        return NextResponse.json({ error: 'This account uses Google Sign-In. Please use the Google button to log in.' }, { status: 403 });
      }

      const isPasswordValid = await verifyPassword(password, user.password_hash);

      if (!isPasswordValid) {
        return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
      }

      // Update last_seen on successful login
      await db.query(`UPDATE "User" SET last_seen = NOW() WHERE user_name = $1`, [username]);
      
      // Return the phone_verified status
      return NextResponse.json({ 
        username: user.user_name, 
        email: user.email,
        phone_verified: user.phone_verified 
      });
    }
  } catch (error) {
    console.error('Login Error:', error);
    return NextResponse.json({ error: 'An internal server error occurred.' }, { status: 500 });
  }
}