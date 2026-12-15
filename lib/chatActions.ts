import { supabase } from "./supabase";

/** Each returns an error message, or null on success. Nothing here touches other chats or accounts. */
export async function renameChat(id: string, name: string) {
  const { error } = await supabase.rpc("rename_chat", { p_chat: id, p_name: name });
  return error ? error.message : null;
}

export async function deleteChat(id: string) {
  const files = await supabase.storage.from("chat-images").list(id, { limit: 1000 });
  if (files.data?.length) await supabase.storage.from("chat-images").remove(files.data.map((f) => `${id}/${f.name}`));
  const { data, error } = await supabase.from("chats").delete().eq("id", id).select("id");
  if (error) return error.message;
  return data?.length ? null : "Couldn't delete this chat.";
}

export async function leaveChat(id: string, userId: string) {
  const { error } = await supabase.from("chat_members").delete().eq("chat_id", id).eq("user_id", userId);
  return error ? error.message : null;
}

export async function removeMember(id: string, userId: string) {
  return leaveChat(id, userId);
}
