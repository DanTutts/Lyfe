export type Household = {
  id: string;
  name: string;
  invite_code: string;
  timezone: string;
};

export type Member = {
  id: string;
  household_id: string;
  user_id: string | null;
  name: string;
  kind: "adult" | "child";
  role: "admin" | "member";
  email: string | null;
  can_see_spaces: string[];
  can_see_categories: string[];
  colour: string;
  plan_time: string;
  checkin_time: string;
};

export type Category = {
  id: string;
  name: string;
  colour: string;
  is_core: boolean;
  sort: number;
};

export type Item = {
  id: string;
  title: string;
  notes: string | null;
  category_id: string | null;
  owner_id: string | null;
  state: "suggested" | "inbox" | "backlog" | "done" | "snoozed" | "dropped";
  size: "quick" | "medium" | "big" | null;
  due_date: string | null;
  repeat_rule: "weekly" | "monthly" | "quarterly" | "yearly" | null;
  rollover_count: number;
  private_to: string | null;
  created_by: string | null;
  created_at: string;
  categories?: Category | null;
};

export type Pick = {
  id: string;
  item_id: string;
  member_id: string | null;
  day: string;
  done: boolean;
  items: Item;
};

export type Checkin = {
  id: string;
  member_id: string;
  day: string;
  mood: number;
  energy: "low" | "medium" | "high" | null;
  one_line: string | null;
  appreciate: string | null;
  needs: string[];
  question: string | null;
  answer: string | null;
  shared: boolean;
};

export type Prompt = {
  id: string;
  kind: "question" | "us";
  text: string;
  active: boolean;
};

export type Invite = {
  id: string;
  code: string;
  name: string;
  email: string | null;
  kind: "adult" | "child";
  member_id: string | null;
  make_admin: boolean;
  used_at: string | null;
  expires_at: string;
};
