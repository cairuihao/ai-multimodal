CommonJs与ES Modules的区别
1:commonJS 导入使用require方法，module使用import
2:common导出使用module.exports/exports；module使用export
3:common是同步加载；EsMoudel是异步加载；
4:文件引入扩展名common可以省略，ESModule需要全路径与扩展名
5:common Js不支持Tree-Shaking； EsModule支持；
6: Commonjs是node规范；EsModule是javascripe规范

node模块加载流程
1 模块解析：按路径类型查找模块 
路径格式分为：裸模块，相对路径，绝对路径
裸模块：比如require('fs') import axios 先从node自己的内置模块去查找（fs,path）;没有的话再查node_modules；逐级向上查找直到根目录
找到文件包后读取package.json的exports字段
2 模块包装：使用函数隔离作用域并注入变量
3 模块缓存：模块只执行一次并缓存结果

I/O是输入/输出，如文件读取、数据库访问、网络请求等
Node.js不等待操作完成，立即交给系统处理
操作完成后，通过回调返回结果给主线程;
优点:主线程不会被阻塞，可快速响应更多请求，实现了高并发处理

libuv:Node.js的异步I/O底层库(用C语言编写)
内置线程池(默认4个线程)执行阻塞型任务
主线程发起异步请求后，立即返回往下执行
libuv 在线程池中完成操作，结果交回事件循环
libuv+线程池实现系统层级的多线程协同

Node.js不适合处理CPU密集型任务。
示例:大型Excel文件数据校验与处理会阻塞主线程。
适合1/O密集型场景如WebAPI服务、实时聊天。
重计算任务建议用微服务或 Worker Threads。

node发起一个i/o事件并不会等待结果返回，而是交给底层系统libuv处理，主线程继续执行任务，libuv内部维护一个线程池，负责处理异步任务，等操作完成后，事件通过事件循环机制去调度主线程中的回调函数去处理异步任务，整个过程依靠js主线程+线程池协同完成

Node安全开发与漏洞防范
XSS:输入转义或白名单过滤
SQL注入:使用参数化查询，避免拼接
DoS:超大请求体；发送海量数据；触发复杂计算
1:限制请求体大小和上传文件大小
2:添加请求速率限制
3:设置请求超时

SQL语句核心用法：SELECT，WHERE(按条件查)，LIKE(模糊查)，ORDER BY(排序)，LIMIT(限制)
-- SELECT * FROM `user` 
-- SELECT name,age FROM `user`
-- SELECT `name`,age FROM `user` WHERE age>30
-- SELECT name FROM `user` WHERE `name` LIKE '%xiao%'
-- SELECT `name`,age FROM `user` ORDER BY age DESC
-- SELECT `name`,age FROM `user` ORDER BY age ASC
SELECT * FROM `user` ORDER BY age DESC LIMIT 2

sql插入(insert),更新(update),删除(delete)
插入数据
insert into 表名 (字段1。。。) values (值1.。。)
insert into user (name,age) values ('zhangsan', 10)
更新数据
update 表名 set 字段=值 where 条件
update user set name=‘李四’ where id=1
删除数据
delete from 表名 where 条件（物理删除）
delete from user where ID=1
表结构增加is_delete字段，默认值为0（软删除--标记删除）要删除掉时候通过update将is_delete更新为1
select * from user where is_delete=0;

关于Node后段开发需要安装的插件及作用：
cors:解决跨域，允许前端访问后端API
helmet:加HTTP安全头，防XSS、点击劫持
morgan:记录请求日志(方法、URL等)，助调试/监控
dotenv:加载.env文件，管理敏感信息(数据库密码等)
bcryptjs:密码哈希加密，防泄露后破解
jsonwebtoken:生成JWT令牌，实现登录权限控制
multer:处理图片上传(指定路径、限大小/类型)