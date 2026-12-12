import { Router, Request, Response } from 'express';
import { getUserNotifications, markNotificationsAsRead } from '../redis';

const router = Router();

/**
 * GET /notifications/:userId
 * Returns recent notifications and the current unread count for a user.
 */
router.get('/:userId', async (req: Request, res: Response) => {
  try {
    const userId = String(req.params.userId);
    const data = await getUserNotifications(userId);
    res.json(data);
  } catch (err) {
    console.error('[REST] Failed to fetch notifications:', err);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

/**
 * POST /notifications/:userId/read
 * Resets the unread notification counter for a user.
 */
router.post('/:userId/read', async (req: Request, res: Response) => {
  try {
    const userId = String(req.params.userId);
    await markNotificationsAsRead(userId);
    res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('[REST] Failed to mark notifications as read:', err);
    res.status(500).json({ error: 'Failed to mark notifications as read' });
  }
});

export default router;
