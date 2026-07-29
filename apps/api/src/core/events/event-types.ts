export type AppEvents = {
  'user.registered': {
    userId: string;
    email: string;
    name: string;
  };
  'user.logged_in': {
    userId: string;
    ipAddress?: string;
  };
};
