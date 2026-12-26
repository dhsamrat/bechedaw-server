
// import dotenv from "dotenv";
// import { betterAuth } from "better-auth";
// import { mongodbAdapter } from "better-auth/adapters/mongodb";
// import { MongoClient } from "mongodb";

// dotenv.config();

// const MONGODB_URI = process.env.MONGODB_URI;

// if (!MONGODB_URI) {
//   throw new Error("MONGODB_URI is not defined");
// }

// if (!process.env.BETTER_AUTH_SECRET) {
//   throw new Error("BETTER_AUTH_SECRET is not defined");
// }

// if (!process.env.BETTER_AUTH_URL) {
//   throw new Error("BETTER_AUTH_URL is not defined");
// }

// const client = new MongoClient(MONGODB_URI);
// const db = client.db(process.env.DB_NAME || "bechedaw");

// export const auth = betterAuth({
//   appName: "Bechedaw",

//   database: mongodbAdapter(db),

//   secret: process.env.BETTER_AUTH_SECRET,

//   baseURL: process.env.BETTER_AUTH_URL,

//   emailAndPassword: {
//     enabled: true,
//     minPasswordLength: 8,
//     maxPasswordLength: 128,
//   },

//   trustedOrigins: [
//     process.env.CLIENT_URL || "http://localhost:3000",
//   ],

//   advanced: {
//   defaultCookieAttributes: {
//     sameSite: "none",
//     secure: true,
//     httpOnly: true,
//   },
// },

//   user: {
//     additionalFields: {
//       role: {
//         type: "string",
//         required: false,
//         defaultValue: "user",
//         input: true,
//       },
//       sellerStatus: {
//         type: "string",
//         required: false,
//         input: false,
//       },
//     },
//   },

//   databaseHooks: {
//   user: {
//     create: {
//       before: async (user) => {
//         const role = user.role === "seller" ? "seller" : "user";

//         return {
//           data: {
//             ...user,
//             role,
//             sellerStatus:
//               role === "seller" ? "pending" : "not_applied",
//           },
//         };
//       },
//     },
//   },
// },
// });


import dotenv from "dotenv";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { MongoClient } from "mongodb";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI;
const BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET;
const BETTER_AUTH_URL = process.env.BETTER_AUTH_URL;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

if (!MONGODB_URI) {
  throw new Error("MONGODB_URI is not defined");
}

if (!BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET is not defined");
}

if (!BETTER_AUTH_URL) {
  throw new Error("BETTER_AUTH_URL is not defined");
}

const client = new MongoClient(MONGODB_URI);
const db = client.db(process.env.DB_NAME || "bechedaw");

export const auth = betterAuth({
  appName: "Bechedaw",

  database: mongodbAdapter(db),

  secret: BETTER_AUTH_SECRET,

  baseURL: BETTER_AUTH_URL,

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  socialProviders: {
    google: {
      clientId: GOOGLE_CLIENT_ID || "",
      clientSecret: GOOGLE_CLIENT_SECRET || "",
    },
  },

  trustedOrigins: [
    process.env.CLIENT_URL || "http://localhost:3000",
  ],

  advanced: {
    defaultCookieAttributes: {
      sameSite: "none",
      secure: true,
      httpOnly: true,
    },
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: true,
      },
      sellerStatus: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const role = user.role === "seller" ? "seller" : "user";

          return {
            data: {
              ...user,
              role,
              sellerStatus:
                role === "seller" ? "pending" : "not_applied",
            },
          };
        },
      },
    },
  },
});