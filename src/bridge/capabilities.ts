/**
 * 仅封装 catalog 已 open 的通用能力。玩法专属 API 写在各自 feature 分支。
 * 运输层：request / http 来自 web-router.snippet。
 */
import { http, request, type ReplyInfo } from "./web-router.snippet";

export type UserProfileData = {
  userId: string;
  nickname: string;
  avatarUrl: string;
  uuid?: string;
  /** 233 号 */
  userNumber?: string;
};

/**
 * 经 HttpProxy 请求相对 path。
 * @param path 无前导 /、无完整 URL 的相对路径
 */
export async function proxyHttp<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    body?: Record<string, unknown>;
    query?: Record<string, unknown>;
  } = {},
): Promise<T> {
  return http<T>(path, options);
}

/**
 * 取当前用户展示资料。失败时打日志并返回 undefined。
 */
export async function fetchUserProfile(): Promise<UserProfileData | undefined> {
  const reply: ReplyInfo<UserProfileData> = await request<UserProfileData>("UserProfile_Ask");
  if (reply.result !== 0 || !reply.data?.nickname) {
    console.error("[avatarH5] UserProfile failed", reply.message);
    return undefined;
  }
  return reply.data;
}
