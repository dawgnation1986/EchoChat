import { Api, User } from './api';

/** 我的联系人：只包含已接受好友申请的好友；单向关注/粉丝不算联系人 */
export async function loadContacts(_userId: number): Promise<User[]> {
  try {
    const data = await Api.friendsList();
    return (data.list || []).sort((a, b) =>
      String(a.nickname || a.username || '').localeCompare(String(b.nickname || b.username || ''), 'zh'),
    );
  } catch {
    return [];
  }
}

export async function searchContacts(keyword: string): Promise<User[]> {
  const kw = keyword.trim();
  if (!kw) return [];
  const data = await Api.searchUsers(kw).catch(() => ({ list: [] as User[] }));
  return data.list || [];
}
