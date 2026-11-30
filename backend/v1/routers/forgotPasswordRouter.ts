import express from 'express';
import { Users } from '../database/utils/database.js';
import generateJwtToken from '../utils/generateJwtToken.js';
import { sendPasswordResetMail } from '../utils/sendMail.js';
import { passwordResetEmail } from '../utils/resetEmail.js';

const router = express.Router();

router.post('/', async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email) {
    res.status(400).json({ status: 'error', data: null, message: 'Email not provided' });
    return;
  }

  const user = await Users.getSingleUserByEmail(email);
  // Same answer whether or not the address is registered, so this cannot be used to find out who has an account.
  const reply = () => res.status(200).json({ status: 'success', data: null, message: 'If that email is registered, a reset link has been sent.' });
  if (!user.email || user.userId === null || user.status === 'deactivated') {
    reply();
    return;
  }

  const { forgotPasswordToken } = generateJwtToken(
    { userId: user.userId, email: user.email, role: [] },
    'forgotPassword',
  );
  if (!forgotPasswordToken) throw new Error('Token generation failed');

  const sendRes = await sendPasswordResetMail({
    to: user.email,
    subject: 'Reset your Enterprise Risk Register password',
    html: passwordResetEmail(
      `${process.env.FRONTEND_URL}/reset-password/${forgotPasswordToken}`,
      `${process.env.FRONTEND_URL}/synergetic-logo.png`,
    ),
  });

  if (sendRes.status === 'error') {
    res.status(500).json({ status: 'error', data: null, message: sendRes.message });
    return;
  }

  reply();
});

export default router;
