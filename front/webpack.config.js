const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const MiniCssExtractPlugin = require("mini-css-extract-plugin");
const CopyWebpackPlugin = require("copy-webpack-plugin");
const webpack = require("webpack");
const dotenv = require("dotenv");

dotenv.config();
const env = dotenv.config().parsed || {};
module.exports = {
  mode: "production",
  entry: {
    mainWindow: "./src/mainWindow/Main.ts",
    index: "./src/front/ScriptsStartPage.js",
  },
  output: {
    filename: "[name].[contenthash].js",
    path: path.resolve(__dirname, "dist"),
    clean: true,
    publicPath: "/",
  },
  devtool: "source-map",
  devServer: {
    static: {
      directory: path.join(__dirname, "dist"),
    },
    compress: true,
    port: 3000,
    hot: true,
    open: true,
  },
  plugins: [
    new HtmlWebpackPlugin({
      filename: "mainWindow.html",
      template: "./public/mainWindow.html",
      chunks: ["mainWindow"],
    }),
    new HtmlWebpackPlugin({
      filename: "index.html",
      template: "./public/index.html",
      chunks: ["index"],
    }),
    new MiniCssExtractPlugin({
      filename: "[name].[contenthash].css",
    }),
    new webpack.DefinePlugin({
      "process.env.API_URL": JSON.stringify(process.env.API_URL),
    }),
    new CopyWebpackPlugin({
      patterns: [
        {
          from: "public",
          to: ".",
          globOptions: {
            ignore: ["**/index.html", "**/mainWindow.html", "**/*.pcd"],
          },
        },
      ],
    }),
    new webpack.HotModuleReplacementPlugin(),
    new webpack.DefinePlugin({
            // Внедряем переменные окружения в код
            WEBPACK_CHOOSING_BACK: JSON.stringify(env.CHOOSING_BACK === 'true'),
            WEBPACK_API_URL: JSON.stringify(env.API_URL || 'api.boarslair.ru')
        })
  ],
  module: {
    rules: [
      {
        test: /\.ts$/,
        exclude: /node_modules/,
        use: "ts-loader",
      },
      {
        test: /\.js$/,
        exclude: /node_modules/,
        use: {
          loader: "babel-loader",
          options: {
            presets: ["@babel/preset-env"],
          },
        },
      },
      {
        test: /\.css$/,
        use: [
          MiniCssExtractPlugin.loader,
          {
            loader: "css-loader",
            options: {
              url: false,
              sourceMap: true,
            },
          },
        ],
      },
    ],
  },
  resolve: {
    extensions: [".ts", ".js"],
  },
  performance: {
    hints: false,
  },
};
