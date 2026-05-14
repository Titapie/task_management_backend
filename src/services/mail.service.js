const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS, // Đây là App Password của Gmail
  },
});

exports.sendRegistrationOTPMail = async (email, otp) => {
  const mailOptions = {
    from: `"Task Management App" <${process.env.MAIL_USER}>`,
    to: email,
    subject: 'Mã OTP kích hoạt tài khoản',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 8px;">
        <h2 style="color: #4f46e5; text-align: center;">Kích hoạt tài khoản</h2>
        <p>Chào bạn,</p>
        <p>Cảm ơn bạn đã đăng ký tài khoản Task Management. Vui lòng sử dụng mã OTP dưới đây để kích hoạt tài khoản của bạn:</p>
        <div style="background-color: #f3f4f6; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; color: #1f2937; margin: 20px 0; border-radius: 4px;">
          ${otp}
        </div>
        <p>Mã OTP này có hiệu lực trong <b>15 phút</b>. Nếu bạn không yêu cầu đăng ký, vui lòng bỏ qua email này.</p>
        <hr style="border: 0; border-top: 1px solid #e1e1e1; margin: 20px 0;">
        <p style="font-size: 12px; color: #6b7280; text-align: center;">Đây là email tự động, vui lòng không phản hồi.</p>
      </div>
    `,
  };

  return transporter.sendMail(mailOptions);
};

exports.sendForgotPasswordOTPMail = async (email, otp) => {
  const mailOptions = {
    from: `"Task Management App" <${process.env.MAIL_USER}>`,
    to: email,
    subject: 'Mã OTP xác thực đặt lại mật khẩu',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 8px;">
        <h2 style="color: #4f46e5; text-align: center;">Xác thực mật khẩu</h2>
        <p>Chào bạn,</p>
        <p>Bạn đã yêu cầu đặt lại mật khẩu cho tài khoản Task Management. Vui lòng sử dụng mã OTP dưới đây để hoàn tất quy trình:</p>
        <div style="background-color: #f3f4f6; padding: 15px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; color: #1f2937; margin: 20px 0; border-radius: 4px;">
          ${otp}
        </div>
        <p>Mã OTP này có hiệu lực trong <b>10 phút</b>. Nếu bạn không yêu cầu thay đổi này, vui lòng bỏ qua email này.</p>
        <hr style="border: 0; border-top: 1px solid #e1e1e1; margin: 20px 0;">
        <p style="font-size: 12px; color: #6b7280; text-align: center;">Đây là email tự động, vui lòng không phản hồi.</p>
      </div>
    `,
  };

  return transporter.sendMail(mailOptions);
};

exports.sendWelcomeMail = async (email, name) => {
  const mailOptions = {
    from: `"Task Management App" <${process.env.MAIL_USER}>`,
    to: email,
    subject: 'Chào mừng bạn đến với Task Management App',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 8px;">
        <h2 style="color: #4f46e5; text-align: center;">Chào mừng ${name}!</h2>
        <p>Tài khoản của bạn đã được tạo và kích hoạt thành công.</p>
        <p>Chúc bạn có trải nghiệm tuyệt vời cùng Task Management App!</p>
        <hr style="border: 0; border-top: 1px solid #e1e1e1; margin: 20px 0;">
        <p style="font-size: 12px; color: #6b7280; text-align: center;">Đây là email tự động, vui lòng không phản hồi.</p>
      </div>
    `,
  };

  return transporter.sendMail(mailOptions);
};

exports.sendProjectInvitationMail = async (email, userName, projectName) => {
  const mailOptions = {
    from: `"Task Management App" <${process.env.MAIL_USER}>`,
    to: email,
    subject: `Bạn đã được thêm vào dự án: ${projectName}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 8px;">
        <h2 style="color: #4f46e5; text-align: center;">Thông báo dự án mới</h2>
        <p>Chào ${userName},</p>
        <p>Bạn vừa được thêm vào dự án <b>${projectName}</b> trên hệ thống Task Management.</p>
        <p>Vui lòng đăng nhập vào ứng dụng để xem chi tiết và bắt đầu công việc.</p>
        <hr style="border: 0; border-top: 1px solid #e1e1e1; margin: 20px 0;">
        <p style="font-size: 12px; color: #6b7280; text-align: center;">Đây là email tự động, vui lòng không phản hồi.</p>
      </div>
    `,
  };

  return transporter.sendMail(mailOptions);
};

exports.sendTaskReminderMail = async (email, userName, taskName, projectName, dueDate) => {
  const mailOptions = {
    from: `"Task Management App" <${process.env.MAIL_USER}>`,
    to: email,
    subject: `Nhắc nhở: Công việc sắp hết hạn`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e1e1e1; border-radius: 8px; border-top: 5px solid #f59e0b;">
        <h2 style="color: #f59e0b; text-align: center;">Nhắc nhở công việc</h2>
        <p>Chào ${userName},</p>
        <p>Công việc <b>${taskName}</b> thuộc dự án <b>${projectName}</b> của bạn sắp đến hạn chót.</p>
        <div style="background-color: #fffbeb; padding: 15px; text-align: center; font-size: 18px; color: #b45309; margin: 20px 0; border-radius: 4px; border: 1px solid #fde68a;">
          Hạn chót: ${new Date(dueDate).toLocaleString('vi-VN')}
        </div>
        <p>Vui lòng hoàn thành công việc và cập nhật tiến độ trên hệ thống.</p>
        <hr style="border: 0; border-top: 1px solid #e1e1e1; margin: 20px 0;">
        <p style="font-size: 12px; color: #6b7280; text-align: center;">Đây là email tự động, vui lòng không phản hồi.</p>
      </div>
    `,
  };

  return transporter.sendMail(mailOptions);
};
